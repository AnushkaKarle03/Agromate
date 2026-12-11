import { Router } from "express";
import pool from "../db/pool.js";
import { authenticate, requireRole, requireVerified } from "../middleware/auth.js";
import { haversineKm, normalizeCoordinates, parseGeoQuery } from "../utils/location.js";

const router = Router();

function normalizeAvailabilityDates(value) {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) throw Object.assign(new Error("availability_dates must be an array"), { status: 400 });

  const dates = value.map((date) => String(date));
  const invalid = dates.some((date) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return true;
    const parsed = new Date(`${date}T00:00:00Z`);
    return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date;
  });
  if (invalid) {
    throw Object.assign(new Error("availability_dates must contain valid YYYY-MM-DD dates"), { status: 400 });
  }
  return [...new Set(dates)].sort();
}

function serializeAvailabilityDates(profile) {
  if (!profile) return profile;
  return {
    ...profile,
    availability_dates: (profile.availability_dates || []).map((date) =>
      date instanceof Date
        ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
        : String(date).slice(0, 10)
    ),
  };
}

router.get("/", async (req, res, next) => {
  try {
    const { skill, max_wage, min_rating, district, available_date } = req.query;
    const geo = parseGeoQuery(req.query);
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
    if (available_date) {
      const dates = normalizeAvailabilityDates([available_date]);
      params.push(dates[0]);
      conditions.push(`(cardinality(lp.availability_dates) = 0 OR lp.availability_dates @> ARRAY[$${params.length}]::date[])`);
    }

    const { rows } = await pool.query(
      `SELECT lp.*, u.name, u.is_verified, u.profile_photo_url, u.address, u.gender,
              COALESCE(lp.latitude, u.latitude) AS match_latitude,
              COALESCE(lp.longitude, u.longitude) AS match_longitude
       FROM labourer_profiles lp
       JOIN users u ON lp.user_id = u.id
       WHERE ${conditions.join(" AND ")}
       ORDER BY lp.avg_rating DESC, lp.daily_wage ASC`,
      params
    );

    let results = rows.map((r) => {
      const { match_latitude, match_longitude, latitude, longitude, ...profile } = r;
      const distance = geo
        ? haversineKm(geo.latitude, geo.longitude, match_latitude, match_longitude)
        : null;
      return serializeAvailabilityDates({
        ...profile,
        ...(geo ? { distance_km: distance } : {}),
      });
    });
    if (geo) {
      results = results
        .filter((profile) => profile.distance_km !== null && profile.distance_km <= geo.radius)
        .sort((a, b) => a.distance_km - b.distance_km || Number(b.avg_rating) - Number(a.avg_rating));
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
    res.json({ profile: serializeAvailabilityDates(rows[0]) || null });
  } catch (err) {
    next(err);
  }
});

router.put("/me", authenticate, requireRole("labourer"), requireVerified, async (req, res, next) => {
  try {
    const {
      skills, experience_years, daily_wage, availability_dates, available_from, available_until,
      latitude, longitude, village, district,
    } = req.body;
    const normalizedDates = normalizeAvailabilityDates(availability_dates);
    const wage = daily_wage == null ? 0 : Number(daily_wage);
    if (!Number.isFinite(wage) || wage < 0) {
      return res.status(400).json({ error: "daily_wage must be a non-negative number" });
    }
    const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (
      (available_from !== undefined && !timePattern.test(available_from)) ||
      (available_until !== undefined && !timePattern.test(available_until)) ||
      (available_from !== undefined && available_until !== undefined && available_from >= available_until)
    ) {
      return res.status(400).json({ error: "available_from and available_until must be valid times in ascending order" });
    }
    let coordinates;
    try {
      coordinates = normalizeCoordinates(latitude, longitude);
    } catch (err) {
      return res.status(err.status || 400).json({ error: err.message });
    }
    const { rows } = await pool.query(
      `INSERT INTO labourer_profiles (user_id, skills, experience_years, daily_wage, availability_dates, latitude, longitude, village, district, available_from, available_until)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, COALESCE($10::time, '08:00'), COALESCE($11::time, '17:00'))
       ON CONFLICT (user_id) DO UPDATE SET
         skills = COALESCE($2, labourer_profiles.skills),
         experience_years = COALESCE($3, labourer_profiles.experience_years),
         daily_wage = COALESCE($4, labourer_profiles.daily_wage),
         availability_dates = COALESCE($5, labourer_profiles.availability_dates),
         latitude = COALESCE($6, labourer_profiles.latitude),
         longitude = COALESCE($7, labourer_profiles.longitude),
         village = COALESCE($8, labourer_profiles.village),
         district = COALESCE($9, labourer_profiles.district),
         available_from = COALESCE($10::time, labourer_profiles.available_from),
         available_until = COALESCE($11::time, labourer_profiles.available_until),
         updated_at = NOW()
       RETURNING *`,
      [
        req.user.id,
        skills || [],
        experience_years != null ? Number(experience_years) : 0,
        daily_wage ?? 0,
        normalizedDates ?? [],
        coordinates.latitude,
        coordinates.longitude,
        village || null,
        district || null,
        available_from ?? null,
        available_until ?? null,
      ]
    );
    res.json({ profile: serializeAvailabilityDates(rows[0]) });
  } catch (err) {
    next(err);
  }
});

export default router;
