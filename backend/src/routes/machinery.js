import { Router } from "express";
import pool from "../db/pool.js";
import { authenticate, requireRole, requireVerified } from "../middleware/auth.js";
import { haversineKm, normalizeCoordinates, parseGeoQuery } from "../utils/location.js";

const router = Router();

router.get("/", async (req, res, next) => {
  try {
    const { category, max_price, with_operator, district, available_date } = req.query;
    const geo = parseGeoQuery(req.query);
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
    if (available_date) {
      params.push(available_date);
      conditions.push(`(cardinality(m.availability_dates) = 0 OR m.availability_dates @> ARRAY[$${params.length}]::date[])`);
    }

    const { rows } = await pool.query(
      `SELECT m.*, u.name AS owner_name, u.is_verified AS owner_verified, u.profile_photo_url AS owner_photo,
              COALESCE(m.latitude, u.latitude) AS match_latitude,
              COALESCE(m.longitude, u.longitude) AS match_longitude
       FROM machinery m
       JOIN users u ON m.owner_id = u.id
       WHERE ${conditions.join(" AND ")}
       ORDER BY m.avg_rating DESC, m.created_at DESC`,
      params
    );
    let machinery = rows.map((item) => {
      const { match_latitude, match_longitude, latitude, longitude, ...listing } = item;
      const distance = geo
        ? haversineKm(geo.latitude, geo.longitude, match_latitude, match_longitude)
        : null;
      return { ...listing, ...(geo ? { distance_km: distance } : {}) };
    });
    if (geo) {
      machinery = machinery
        .filter((item) => item.distance_km === null || item.distance_km <= geo.radius)
        .sort((a, b) => {
          if (a.distance_km === null && b.distance_km !== null) return 1;
          if (a.distance_km !== null && b.distance_km === null) return -1;
          return (
            (a.distance_km ?? 0) - (b.distance_km ?? 0) ||
            Number(b.avg_rating) - Number(a.avg_rating)
          );
        });
    }
    res.json({ machinery });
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
      with_operator_option, availability_dates, available_from, available_until,
      latitude, longitude, village, district,
    } = req.body;
    if (!title || !category || price_per_day == null) {
      return res.status(400).json({ error: "title, category, and price_per_day are required" });
    }
    let coordinates;
    try {
      coordinates = normalizeCoordinates(latitude, longitude);
    } catch (err) {
      return res.status(err.status || 400).json({ error: err.message });
    }
    const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (
      (available_from !== undefined && !timePattern.test(available_from)) ||
      (available_until !== undefined && !timePattern.test(available_until)) ||
      (available_from !== undefined && available_until !== undefined && available_from >= available_until)
    ) {
      return res.status(400).json({ error: "available_from and available_until must be valid times in ascending order" });
    }
    const { rows } = await pool.query(
      `INSERT INTO machinery
       (owner_id, title, category, description, photos, price_per_day, price_per_hour, with_operator_option, availability_dates, latitude, longitude, village, district, available_from, available_until)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,COALESCE($14::time, '08:00'),COALESCE($15::time, '17:00'))
       RETURNING *`,
      [
        req.user.id, title.trim(), category.trim(), description || "",
        photos || [], Number(price_per_day), price_per_hour ? Number(price_per_hour) : null,
        Boolean(with_operator_option), availability_dates || [],
        coordinates.latitude, coordinates.longitude, village || null, district || null,
        available_from ?? null, available_until ?? null,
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
