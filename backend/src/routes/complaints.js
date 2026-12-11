import { Router } from "express";
import pool from "../db/pool.js";
import { authenticate } from "../middleware/auth.js";

const router = Router();
router.use(authenticate);

router.post("/", async (req, res, next) => {
  try {
    const { booking_id, category, description } = req.body;
    if (!Number.isInteger(Number(booking_id)) || Number(booking_id) <= 0 ||
        typeof category !== "string" || !category.trim() || category.length > 50 ||
        typeof description !== "string" || !description.trim() || description.length > 5000) {
      return res.status(400).json({ error: "booking_id, category, and description are required" });
    }
    const booking = await pool.query(
      "SELECT id FROM bookings WHERE id = $1 AND (farmer_id = $2 OR provider_id = $2)",
      [booking_id, req.user.id]
    );
    if (!booking.rows.length) return res.status(404).json({ error: "Booking not found" });
    const { rows } = await pool.query(
      `INSERT INTO complaints (booking_id, complainant_id, category, description)
       VALUES ($1,$2,$3,$4)
       RETURNING *`,
      [booking_id, req.user.id, category.trim(), description.trim()]
    );
    res.status(201).json({ complaint: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.get("/my", async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      "SELECT * FROM complaints WHERE complainant_id = $1 ORDER BY created_at DESC",
      [req.user.id]
    );
    res.json({ complaints: rows });
  } catch (err) {
    next(err);
  }
});

export default router;
