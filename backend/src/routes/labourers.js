import { Router } from "express";
import pool from "../db/pool.js";
import { authenticate, requireRole, requireVerified } from "../middleware/auth.js";

const router = Router();

router.get("/", async (req, res, next) => {
  try {
    const { skill, max_wage, min_rating, district, lat, lng, radius_km } = req.query;
    const conditions = ["u.is_suspended = FALSE"];
    const params = [];

    if (skill) {
      params.push(skill.toLowerCase());
      conditions.push(`EXISTS (SELECT 1 FROM unnest(lp.skills) s WHERE LOWER(s) LIKE '%' || $${params.length} || '%')`);
    }
    if (max_wage) {
      params.push(Number(max_wage));
      conditions.push(`lp.daily_wage <= $${params.length}`);
    }
    if (min_rating) {
      params.push(Number(min_rating));
      conditions.push(`lp.avg_rating >= $${params.length}`);
    }
    if (district) {
      params.push(`%${district}%`);
      conditions.push(`lp.district ILIKE $${params.length}`);
    }

    const { rows } = await pool.query(
      `SELECT lp.*, u.name, u.phone, u.is_verified, u.profile_photo_url
       FROM labourer_profiles lp
       JOIN users u ON lp.user_id = u.id
       WHERE ${conditions.join(" AND ")}
       ORDER BY lp.avg_rating DESC, lp.daily_wage ASC`,
      params
    );

    let results = rows;
    if (lat && lng && radius_km) {
      const uLat = Number(lat);
      const uLng = Number(lng);
      const maxDist = Number(radius_km);
      results = rows
        .map((r) => ({ ...r, distance_km: haversineKm(uLat, uLng, r.latitude, r.longitude) }))
        .filter((r) => r.distance_km === null || r.distance_km <= maxDist)
        .sort((a, b) => (a.distance_km ?? 9999) - (b.distance_km ?? 9999));
    }

    res.json({ labourers: results });
  } catch (err) {
    next(err);
  }
});

router.get("/me", authenticate, requireRole("labourer"), async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      "SELECT * FROM labourer_profiles WHERE user_id = $1",
      [req.user.id]
    );
    res.json({ profile: rows[0] || null });
  } catch (err) {
    next(err);
  }
});

router.put("/me", authenticate, requireRole("labourer"), requireVerified, async (req, res, next) => {
  try {
    const { skills, daily_wage, availability_dates, latitude, longitude, village, district } = req.body;
    const { rows } = await pool.query(
      `INSERT INTO labourer_profiles (user_id, skills, daily_wage, availability_dates, latitude, longitude, village, district)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (user_id) DO UPDATE SET
         skills = COALESCE($2, labourer_profiles.skills),
         daily_wage = COALESCE($3, labourer_profiles.daily_wage),
         availability_dates = COALESCE($4, labourer_profiles.availability_dates),
         latitude = COALESCE($5, labourer_profiles.latitude),
         longitude = COALESCE($6, labourer_profiles.longitude),
         village = COALESCE($7, labourer_profiles.village),
         district = COALESCE($8, labourer_profiles.district),
         updated_at = NOW()
       RETURNING *`,
      [req.user.id, skills || [], daily_wage ?? 0, availability_dates || [], latitude ?? null, longitude ?? null, village || null, district || null]
    );
    res.json({ profile: rows[0] });
  } catch (err) {
    next(err);
  }
});

function haversineKm(lat1, lon1, lat2, lon2) {
  if (lat2 == null || lon2 == null) return null;
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

export default router;
