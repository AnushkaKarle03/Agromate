import { Router } from "express";
import pool from "../db/pool.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();

router.post("/", authenticate, requireRole("farmer"), async (req, res, next) => {
  const client = await pool.connect().catch(next);
  if (!client) return;
  try {
    const { booking_id, method, amount } = req.body;
    if (!Number.isInteger(Number(booking_id)) || Number(booking_id) <= 0 ||
        !["cash", "upi_in_person"].includes(method)) {
      return res.status(400).json({ error: "booking_id and a supported in-person payment method are required" });
    }
    await client.query("BEGIN");
    const bRes = await client.query("SELECT * FROM bookings WHERE id = $1 AND farmer_id = $2 FOR UPDATE", [
      booking_id,
      req.user.id,
    ]);
    if (!bRes.rows.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Booking not found" });
    }
    const booking = bRes.rows[0];
    if (!["accepted", "completed"].includes(booking.status)) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "Payment can only be recorded for an accepted or completed booking" });
    }

    const payAmount = Number(booking.amount);
    if (amount != null && (!Number.isFinite(Number(amount)) || Number(amount) !== payAmount)) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Payment amount must match the booking amount" });
    }
    const previous = await client.query(
      "SELECT id FROM payments WHERE booking_id = $1 AND status IN ('pending', 'paid') LIMIT 1",
      [booking.id]
    );
    if (previous.rows.length) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "A payment is already pending or paid for this booking" });
    }

    const { rows } = await client.query(
      `INSERT INTO payments (booking_id, payer_id, amount, method, status)
       VALUES ($1,$2,$3,$4,'pending')
       RETURNING *`,
      [booking.id, req.user.id, payAmount, method]
    );

    await client.query(
      "INSERT INTO notifications (user_id, type, message) VALUES ($1, $2, $3)",
      [booking.provider_id, "payment", `Payment of ₹${payAmount} (${method}) reported for Booking #${booking.id}; confirm receipt in AgroMate.`]
    );
    await client.query("COMMIT");
    res.status(201).json({ payment: rows[0] });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

router.patch("/:id/confirm", authenticate, async (req, res, next) => {
  const paymentId = Number(req.params.id);
  if (!Number.isInteger(paymentId) || paymentId <= 0) {
    return res.status(400).json({ error: "Payment id must be a positive integer" });
  }

  const client = await pool.connect().catch(next);
  if (!client) return;
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      `SELECT payment.id, payment.status, payment.payer_id, payment.booking_id,
              booking.provider_id, booking.status AS booking_status
       FROM payments payment
       JOIN bookings booking ON booking.id = payment.booking_id
       WHERE payment.id = $1
       FOR UPDATE OF payment, booking`,
      [paymentId]
    );
    if (!rows.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Payment not found" });
    }

    const payment = rows[0];
    if (payment.provider_id !== req.user.id) {
      await client.query("ROLLBACK");
      return res.status(403).json({ error: "Only the booking provider can confirm payment receipt" });
    }
    if (payment.status !== "pending" || !["accepted", "completed"].includes(payment.booking_status)) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "This payment cannot be confirmed" });
    }

    const { rows: updated } = await client.query(
      "UPDATE payments SET status = 'paid', updated_at = NOW() WHERE id = $1 RETURNING *",
      [payment.id]
    );
    await client.query(
      "INSERT INTO notifications (user_id, type, message) VALUES ($1, $2, $3)",
      [payment.payer_id, "payment", `Receipt of payment for Booking #${payment.booking_id} was confirmed by the provider.`]
    );
    await client.query("COMMIT");
    res.json({ payment: updated[0] });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

export default router;
