import { Router } from "express";
import pool from "../db/pool.js";
import { authenticate, requireRole, requireVerified } from "../middleware/auth.js";

const router = Router();

router.get("/", authenticate, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT b.*,
              f.name AS farmer_name, f.phone AS farmer_phone,
              p.name AS provider_name, p.phone AS provider_phone,
              m.title AS machinery_title,
              pay.id AS payment_id, pay.status AS payment_status, pay.method AS payment_method
       FROM bookings b
       JOIN users f ON b.farmer_id = f.id
       JOIN users p ON b.provider_id = p.id
       LEFT JOIN machinery m ON b.machinery_id = m.id
       LEFT JOIN LATERAL (
         SELECT id, status, method FROM payments WHERE booking_id = b.id ORDER BY created_at DESC LIMIT 1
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
  const client = await pool.connect().catch(next);
  if (!client) return;
  try {
    const { provider_id, booking_type, job_id, machinery_id, with_operator, booking_date, amount } = req.body;
    const providerId = Number(provider_id);
    if (!Number.isInteger(providerId) || providerId <= 0 || providerId === req.user.id) {
      return res.status(400).json({ error: "provider_id must identify another user" });
    }
    if (!["labourer", "machinery"].includes(booking_type) || !/^\d{4}-\d{2}-\d{2}$/.test(String(booking_date || ""))) {
      return res.status(400).json({ error: "provider_id, booking_type, and booking_date are required" });
    }
    const date = new Date(`${booking_date}T00:00:00Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== booking_date) {
      return res.status(400).json({ error: "booking_date must be a valid YYYY-MM-DD date" });
    }
    if ((booking_type === "machinery" && (!Number.isInteger(Number(machinery_id)) || Number(machinery_id) <= 0)) ||
        (booking_type === "labourer" && machinery_id != null)) {
      return res.status(400).json({ error: "machinery_id is required only for machinery bookings" });
    }
    if (job_id != null) {
      const job = await client.query("SELECT id FROM jobs WHERE id = $1 AND farmer_id = $2", [job_id, req.user.id]);
      if (!job.rows.length) return res.status(404).json({ error: "Job not found for this farmer" });
    }

    const providerResult = await client.query(
      "SELECT id, role, roles FROM users WHERE id = $1 AND is_suspended = FALSE",
      [providerId]
    );
    if (!providerResult.rows.length) return res.status(404).json({ error: "Provider not found" });
    const providerRoles = [...new Set([...(providerResult.rows[0].roles || []), providerResult.rows[0].role])];
    const requiredRole = booking_type === "machinery" ? "owner" : "labourer";
    if (!providerRoles.includes(requiredRole)) {
      return res.status(400).json({ error: `Provider must have the ${requiredRole} role` });
    }

    let listing = null;
    if (booking_type === "machinery") {
      const { rows } = await client.query(
        "SELECT id, owner_id, availability_dates, price_per_day FROM machinery WHERE id = $1",
        [machinery_id]
      );
      if (!rows.length || rows[0].owner_id !== providerId) {
        return res.status(404).json({ error: "Machinery listing not found for this provider" });
      }
      listing = rows[0];
    }

    if (booking_type === "labourer") {
      const availability = await client.query(
        "SELECT availability_dates, daily_wage FROM labourer_profiles WHERE user_id = $1",
        [providerId]
      );
      const availableDates = (availability.rows[0]?.availability_dates || []).map((date) =>
        date instanceof Date
          ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
          : String(date).slice(0, 10)
      );
      if (availableDates.length && !availableDates.includes(booking_date)) {
        return res.status(409).json({ error: "Labourer is not available on this date" });
      }
      listing = availability.rows[0] || null;
    } else {
      const availableDates = (listing.availability_dates || []).map((value) => String(value).slice(0, 10));
      if (availableDates.length && !availableDates.includes(booking_date)) {
        return res.status(409).json({ error: "Machinery is not available on this date" });
      }
    }
    if (!listing) return res.status(409).json({ error: "Provider has no active listing for this booking" });
    const expectedAmount = Number(booking_type === "machinery" ? listing.price_per_day : listing.daily_wage);
    const bookingAmount = amount === undefined ? expectedAmount : Number(amount);
    if (!Number.isFinite(bookingAmount) || bookingAmount < 0 || bookingAmount !== expectedAmount) {
      return res.status(400).json({ error: "amount must match the provider's listed daily price" });
    }

    await client.query("BEGIN");
    const conflictQuery = booking_type === "machinery"
      ? "SELECT id FROM bookings WHERE machinery_id = $1 AND booking_date = $2 AND status = 'accepted' LIMIT 1"
      : "SELECT id FROM bookings WHERE provider_id = $1 AND booking_date = $2 AND status = 'accepted' LIMIT 1";
    const conflictKey = booking_type === "machinery" ? Number(machinery_id) : providerId;
    const conflict = await client.query(conflictQuery, [conflictKey, booking_date]);
    if (conflict.rows.length) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "Provider or machinery is already booked on this date" });
    }
    const { rows } = await client.query(
      `INSERT INTO bookings (farmer_id, provider_id, booking_type, job_id, machinery_id, with_operator, booking_date, amount)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING *`,
      [
        req.user.id, providerId, booking_type,
        job_id || null, machinery_id || null,
        Boolean(with_operator), booking_date, bookingAmount,
      ]
    );
    await client.query(
      "INSERT INTO notifications (user_id, type, message) VALUES ($1, $2, $3)",
      [providerId, "booking_request", `New ${booking_type} booking request from ${req.user.name} for ${booking_date}.`]
    );
    await client.query("COMMIT");
    res.status(201).json({ booking: rows[0] });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    if (err.code === "23505") {
      return res.status(409).json({ error: "An active booking already exists for this provider and date" });
    }
    next(err);
  } finally {
    client.release();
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

    const isFarmer = booking.farmer_id === req.user.id;
    const isProvider = booking.provider_id === req.user.id;
    const allowedTransitions = {
      pending: isProvider ? ["accepted", "rejected"] : [],
      accepted: isProvider ? ["completed", "cancelled"] : isFarmer ? ["cancelled"] : [],
    };
    if (!(allowedTransitions[booking.status] || []).includes(status)) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "This booking status transition is not allowed" });
    }

    if (status === "accepted") {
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
    const notifyUser = req.user.id === booking.farmer_id ? booking.provider_id : booking.farmer_id;
    await client.query(
      "INSERT INTO notifications (user_id, type, message) VALUES ($1, $2, $3)",
      [notifyUser, "booking_status", `Booking #${booking.id} status changed to ${status}.`]
    );
    await client.query("COMMIT");
    res.json({ booking: updated.rows[0] });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    if (err.code === "23505") {
      return res.status(409).json({ error: "Provider or machinery is already booked on this date" });
    }
    next(err);
  } finally {
    client.release();
  }
});

router.post("/:id/rating", authenticate, async (req, res, next) => {
  try {
    const { score, comment } = req.body;
    if (!Number.isInteger(Number(score)) || Number(score) < 1 || Number(score) > 5) {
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
