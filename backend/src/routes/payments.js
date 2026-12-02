import { Router } from "express";
import pool from "../db/pool.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { createNotification } from "../services/notifications.js";

const router = Router();

router.post("/", authenticate, requireRole("farmer"), async (req, res, next) => {
  try {
    const { booking_id, method, amount } = req.body;
    if (!booking_id || !method) {
      return res.status(400).json({ error: "booking_id and method are required" });
    }
    const bRes = await pool.query("SELECT * FROM bookings WHERE id = $1 AND farmer_id = $2", [
      booking_id,
      req.user.id,
    ]);
    if (!bRes.rows.length) return res.status(404).json({ error: "Booking not found" });
    const booking = bRes.rows[0];

    const payAmount = amount != null ? Number(amount) : Number(booking.amount);
    const status = "paid";
    const orderId = method === "razorpay" ? `order_test_${Date.now()}` : null;
    const paymentId = method === "razorpay" ? `pay_test_${Date.now()}` : null;

    const { rows } = await pool.query(
      `INSERT INTO payments (booking_id, payer_id, amount, method, razorpay_order_id, razorpay_payment_id, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       RETURNING *`,
      [booking.id, req.user.id, payAmount, method, orderId, paymentId, status]
    );

    await createNotification(
      booking.provider_id,
      "payment",
      `Payment of ₹${payAmount} (${method}) recorded for Booking #${booking.id}.`
    );

    res.status(201).json({ payment: rows[0] });
  } catch (err) {
    next(err);
  }
});

export default router;
