import { Router } from "express";
import pool from "../db/pool.js";
import { authenticate, requireRole, requireVerified } from "../middleware/auth.js";

const router = Router();

router.get("/", async (req, res, next) => {
  try {
    const { category, max_price, with_operator, district } = req.query;
    const conditions = ["u.is_suspended = FALSE"];
    const params = [];

    if (category) {
      params.push(`%${category}%`);
      conditions.push(`m.category ILIKE $${params.length}`);
    }
    if (max_price) {
      params.push(Number(max_price));
      conditions.push(`m.price_per_day <= $${params.length}`);
    }
    if (with_operator === "true") {
      conditions.push("m.with_operator_option = TRUE");
    }
    if (district) {
      params.push(`%${district}%`);
      conditions.push(`m.district ILIKE $${params.length}`);
    }

    const { rows } = await pool.query(
      `SELECT m.*, u.name AS owner_name, u.phone AS owner_phone, u.is_verified AS owner_verified
       FROM machinery m
       JOIN users u ON m.owner_id = u.id
       WHERE ${conditions.join(" AND ")}
       ORDER BY m.avg_rating DESC, m.created_at DESC`,
      params
    );
    res.json({ machinery: rows });
  } catch (err) {
    next(err);
  }
});

router.get("/my", authenticate, requireRole("owner"), async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      "SELECT * FROM machinery WHERE owner_id = $1 ORDER BY created_at DESC",
      [req.user.id]
    );
    res.json({ machinery: rows });
  } catch (err) {
    next(err);
  }
});

router.post("/", authenticate, requireRole("owner"), requireVerified, async (req, res, next) => {
  try {
    const {
      title, category, description, photos, price_per_day, price_per_hour,
      with_operator_option, availability_dates, latitude, longitude, village, district,
    } = req.body;
    if (!title || !category || price_per_day == null) {
      return res.status(400).json({ error: "title, category, and price_per_day are required" });
    }
    const { rows } = await pool.query(
      `INSERT INTO machinery
       (owner_id, title, category, description, photos, price_per_day, price_per_hour, with_operator_option, availability_dates, latitude, longitude, village, district)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
       RETURNING *`,
      [
        req.user.id, title.trim(), category.trim(), description || "",
        photos || [], Number(price_per_day), price_per_hour ? Number(price_per_hour) : null,
        Boolean(with_operator_option), availability_dates || [],
        latitude ?? null, longitude ?? null, village || null, district || null,
      ]
    );
    res.status(201).json({ machine: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", authenticate, requireRole("owner"), async (req, res, next) => {
  try {
    const { rowCount } = await pool.query(
      "DELETE FROM machinery WHERE id = $1 AND owner_id = $2",
      [req.params.id, req.user.id]
    );
    if (!rowCount) return res.status(404).json({ error: "Machinery listing not found" });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
