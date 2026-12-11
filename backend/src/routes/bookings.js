import { Router } from "express";
import pool from "../db/pool.js";
import { authenticate, requireRole, requireVerified } from "../middleware/auth.js";
import { createNotification } from "../services/notifications.js";

const router = Router();

router.get("/", authenticate, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT b.*,
              f.name AS farmer_name, f.phone AS farmer_phone,
              p.name AS provider_name, p.phone AS provider_phone,
              m.title AS machinery_title,
              pay.status AS payment_status, pay.method AS payment_method
       FROM bookings b
       JOIN users f ON b.farmer_id = f.id
       JOIN users p ON b.provider_id = p.id
       LEFT JOIN machinery m ON b.machinery_id = m.id
       LEFT JOIN LATERAL (
         SELECT status, method FROM payments WHERE booking_id = b.id ORDER BY created_at DESC LIMIT 1
       ) pay ON TRUE
       WHERE b.farmer_id = $1 OR b.provider_id = $1
       ORDER BY b.created_at DESC`,
      [req.user.id]
    );
    res.json({ bookings: rows });
  } catch (err) {
    next(err);
  }
});

router.post("/", authenticate, requireRole("farmer"), requireVerified, async (req, res, next) => {
  try {
    const { provider_id, booking_type, job_id, machinery_id, with_operator, booking_date, amount } = req.body;
    if (!provider_id || !booking_type || !booking_date) {
      return res.status(400).json({ error: "provider_id, booking_type, and booking_date are required" });
    }
    if (booking_type === "labourer") {
      const availability = await pool.query(
        "SELECT availability_dates FROM labourer_profiles WHERE user_id = $1",
        [provider_id]
      );
      const availableDates = (availability.rows[0]?.availability_dates || []).map((date) =>
        date instanceof Date
          ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
          : String(date).slice(0, 10)
      );
      if (availableDates.length && !availableDates.includes(booking_date)) {
        return res.status(409).json({ error: "Labourer is not available on this date" });
      }
    }

    // Check if already booked on that date
    const conflictQuery =
      booking_type === "machinery" && machinery_id
        ? "SELECT id FROM bookings WHERE machinery_id = $1 AND booking_date = $2 AND status = 'accepted'"
        : "SELECT id FROM bookings WHERE provider_id = $1 AND booking_date = $2 AND status = 'accepted'";
    const conflictParam = booking_type === "machinery" && machinery_id ? machinery_id : provider_id;
    const conflict = await pool.query(conflictQuery, [conflictParam, booking_date]);
    if (conflict.rows.length) {
      return res.status(409).json({ error: "Provider or machinery is already booked on this date" });
    }

    const { rows } = await pool.query(
      `INSERT INTO bookings (farmer_id, provider_id, booking_type, job_id, machinery_id, with_operator, booking_date, amount)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING *`,
      [
        req.user.id, provider_id, booking_type,
        job_id || null, machinery_id || null,
        Boolean(with_operator), booking_date, Number(amount || 0),
      ]
    );
    await createNotification(
      provider_id,
      "booking_request",
      `New ${booking_type} booking request from ${req.user.name} for ${booking_date}.`
    );
    res.status(201).json({ booking: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.patch("/:id/status", authenticate, async (req, res, next) => {
  const client = await pool.connect();
  try {
    const { status } = req.body;
    const allowed = ["accepted", "rejected", "cancelled", "completed"];
    if (!allowed.includes(status)) {
      return res.status(400).json({ error: "Invalid status" });
    }

    await client.query("BEGIN");
    const { rows } = await client.query("SELECT * FROM bookings WHERE id = $1 FOR UPDATE", [req.params.id]);
    if (!rows.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Booking not found" });
    }
    const booking = rows[0];

    if (booking.farmer_id !== req.user.id && booking.provider_id !== req.user.id) {
      await client.query("ROLLBACK");
      return res.status(403).json({ error: "Not authorized for this booking" });
    }

    if (status === "accepted") {
      if (booking.provider_id !== req.user.id) {
        await client.query("ROLLBACK");
        return res.status(403).json({ error: "Only the provider can accept a booking" });
      }
      const conflictQuery =
        booking.booking_type === "machinery" && booking.machinery_id
          ? "SELECT id FROM bookings WHERE machinery_id = $1 AND booking_date = $2 AND status = 'accepted' AND id != $3"
          : "SELECT id FROM bookings WHERE provider_id = $1 AND booking_date = $2 AND status = 'accepted' AND id != $3";
      const conflictParam =
        booking.booking_type === "machinery" && booking.machinery_id
          ? booking.machinery_id
          : booking.provider_id;
      const conflict = await client.query(conflictQuery, [conflictParam, booking.booking_date, booking.id]);
      if (conflict.rows.length) {
        await client.query("ROLLBACK");
        return res.status(409).json({ error: "Double booking conflict: date already accepted" });
      }
    }

    const updated = await client.query(
      "UPDATE bookings SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *",
      [status, booking.id]
    );
    await client.query("COMMIT");

    const notifyUser = req.user.id === booking.farmer_id ? booking.provider_id : booking.farmer_id;
    await createNotification(
      notifyUser,
      "booking_status",
      `Booking #${booking.id} status changed to ${status}.`
    );

    res.json({ booking: updated.rows[0] });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

router.post("/:id/rating", authenticate, async (req, res, next) => {
  try {
    const { score, comment } = req.body;
    if (!score || score < 1 || score > 5) {
      return res.status(400).json({ error: "score must be between 1 and 5" });
    }
    const bRes = await pool.query("SELECT * FROM bookings WHERE id = $1", [req.params.id]);
    if (!bRes.rows.length) return res.status(404).json({ error: "Booking not found" });
    const booking = bRes.rows[0];
    if (booking.status !== "completed") {
      return res.status(400).json({ error: "Ratings are only allowed after booking is completed" });
    }
    if (booking.farmer_id !== req.user.id && booking.provider_id !== req.user.id) {
      return res.status(403).json({ error: "Not a participant of this booking" });
    }
    const targetUserId = req.user.id === booking.farmer_id ? booking.provider_id : booking.farmer_id;

    const { rows } = await pool.query(
      `INSERT INTO ratings (booking_id, reviewer_id, target_user_id, machinery_id, score, comment)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING *`,
      [booking.id, req.user.id, targetUserId, booking.machinery_id, Number(score), comment || ""]
    );

    // Update avg_rating on labourer_profiles or machinery if applicable
    await pool.query(
      `UPDATE labourer_profiles
       SET avg_rating = (SELECT ROUND(AVG(score)::numeric, 2) FROM ratings WHERE target_user_id = $1),
           rating_count = (SELECT COUNT(*) FROM ratings WHERE target_user_id = $1)
       WHERE user_id = $1`,
      [targetUserId]
    );
    if (booking.machinery_id) {
      await pool.query(
        `UPDATE machinery
         SET avg_rating = (SELECT ROUND(AVG(score)::numeric, 2) FROM ratings WHERE machinery_id = $1),
             rating_count = (SELECT COUNT(*) FROM ratings WHERE machinery_id = $1)
         WHERE id = $1`,
        [booking.machinery_id]
      );
    }

    res.status(201).json({ rating: rows[0] });
  } catch (err) {
    if (err.code === "23505") {
      return res.status(409).json({ error: "You have already rated this booking" });
    }
    next(err);
  }
});

export default router;
