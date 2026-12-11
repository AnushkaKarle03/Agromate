import { Router } from "express";
import pool from "../db/pool.js";
import { authenticate, requireRole, requireVerified } from "../middleware/auth.js";
import { createNotification } from "../services/notifications.js";
import { haversineKm, normalizeCoordinates, parseGeoQuery } from "../utils/location.js";

const router = Router();

function normalizeTarget(targetType, targetRole) {
  if (targetType === "machine" || targetRole === "owner") {
    return { targetType: "machine", targetRole: "owner" };
  }
  return { targetType: "labour", targetRole: "labourer" };
}

router.get("/", async (req, res, next) => {
  try {
    const { skill, status, district, target_role, target_type } = req.query;
    const geo = parseGeoQuery(req.query);
    const conditions = ["u.is_suspended = FALSE"];
    const params = [];

    if (status) {
      params.push(status);
      conditions.push(`j.status = $${params.length}`);
    } else {
      conditions.push("j.status = 'open'");
    }
    if (skill) {
      params.push(`%${skill}%`);
      conditions.push(`j.required_skill ILIKE $${params.length}`);
    }
    if (district) {
      params.push(`%${district}%`);
      conditions.push(`j.district ILIKE $${params.length}`);
    }
    if (target_type) {
      params.push(target_type);
      conditions.push(`j.target_type = $${params.length}`);
    } else if (target_role) {
      params.push(target_role);
      conditions.push(`j.target_role = $${params.length}`);
    }

    const { rows } = await pool.query(
      `SELECT j.*, u.name AS farmer_name, u.profile_photo_url AS farmer_photo,
              COALESCE(j.latitude, u.latitude) AS match_latitude,
              COALESCE(j.longitude, u.longitude) AS match_longitude
       FROM jobs j
       JOIN users u ON j.farmer_id = u.id
       WHERE ${conditions.join(" AND ")}
       ORDER BY j.work_date ASC, j.created_at DESC`,
      params
    );
    let jobs = rows.map((item) => {
      const { match_latitude, match_longitude, latitude, longitude, ...job } = item;
      const distance = geo
        ? haversineKm(geo.latitude, geo.longitude, match_latitude, match_longitude)
        : null;
      return { ...job, ...(geo ? { distance_km: distance } : {}) };
    });
    if (geo) {
      jobs = jobs
        .filter((job) => job.distance_km !== null && job.distance_km <= geo.radius)
        .sort((a, b) => a.distance_km - b.distance_km || String(a.work_date).localeCompare(String(b.work_date)));
    }
    res.json({ jobs });
  } catch (err) {
    next(err);
  }
});

router.get("/my", authenticate, requireRole("farmer"), async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT j.*,
        (SELECT COUNT(*) FROM job_applications ja WHERE ja.job_id = j.id) AS application_count,
        (SELECT COUNT(*) FROM job_requests jr WHERE jr.job_id = j.id AND jr.status = 'chosen') AS chosen_count
       FROM jobs j
       WHERE j.farmer_id = $1
       ORDER BY j.created_at DESC`,
      [req.user.id]
    );
    res.json({ jobs: rows });
  } catch (err) {
    next(err);
  }
});

async function getMyJobRequests(req, res, next) {
  try {
    const { rows } = await pool.query(
      `SELECT jr.*, j.title, j.required_skill, j.wage_offered, j.work_date, j.village, j.district, j.target_role, j.target_type,
              f.name AS farmer_name,
              CASE WHEN jr.status = 'chosen' THEN f.phone ELSE NULL END AS farmer_phone
       FROM job_requests jr
       JOIN jobs j ON jr.job_id = j.id
       JOIN users f ON j.farmer_id = f.id
       WHERE jr.worker_id = $1
       ORDER BY jr.created_at DESC`,
      [req.user.id]
    );
    res.json({ requests: rows });
  } catch (err) {
    next(err);
  }
}

router.get("/requests/my", authenticate, requireRole("labourer", "owner"), getMyJobRequests);
router.get("/requests/me", authenticate, requireRole("labourer", "owner"), getMyJobRequests);

router.post("/", authenticate, requireRole("farmer"), requireVerified, async (req, res, next) => {
  try {
    const {
      title, description, required_skill, wage_offered, work_date,
      latitude, longitude, village, district, needed_count, people_needed, target_role, target_type,
      work_start_time, work_end_time,
    } = req.body;
    if (!title || !required_skill || wage_offered == null || !work_date) {
      return res.status(400).json({ error: "title, required_skill, wage_offered, and work_date are required" });
    }
    const rawCount = needed_count ?? people_needed ?? 1;
    const count = Number(rawCount);
    if (!Number.isInteger(count) || count <= 0) {
      return res.status(400).json({ error: "people_needed must be a positive integer" });
    }
    const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (
      (work_start_time && !timePattern.test(work_start_time)) ||
      (work_end_time && !timePattern.test(work_end_time)) ||
      (Boolean(work_start_time) !== Boolean(work_end_time)) ||
      (work_start_time && work_end_time && work_start_time >= work_end_time)
    ) {
      return res.status(400).json({ error: "work_start_time and work_end_time must be valid times in ascending order" });
    }
    let coordinates;
    try {
      coordinates = normalizeCoordinates(latitude, longitude);
    } catch (err) {
      return res.status(err.status || 400).json({ error: err.message });
    }
    const { targetType, targetRole } = normalizeTarget(target_type, target_role);

    const { rows } = await pool.query(
      `INSERT INTO jobs (farmer_id, title, description, required_skill, wage_offered, work_date, latitude, longitude, village, district, needed_count, people_needed, target_role, target_type, work_start_time, work_end_time)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11,$12,$13,$14,$15)
       RETURNING *`,
      [
        req.user.id, title.trim(), description || "", required_skill.trim(),
        Number(wage_offered), work_date, coordinates.latitude, coordinates.longitude,
        village || null, district || null, count, targetRole, targetType, work_start_time || null, work_end_time || null,
      ]
    );
    res.status(201).json({ job: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.get("/:id/candidates", authenticate, requireRole("farmer"), async (req, res, next) => {
  try {
    const jobRes = await pool.query("SELECT j.*, COALESCE(j.latitude, f.latitude) AS match_latitude, COALESCE(j.longitude, f.longitude) AS match_longitude FROM jobs j JOIN users f ON f.id = j.farmer_id WHERE j.id = $1 AND j.farmer_id = $2", [
      req.params.id,
      req.user.id,
    ]);
    if (!jobRes.rows.length) return res.status(404).json({ error: "Job not found" });
    const job = jobRes.rows[0];

    const skillPattern = `%${job.required_skill}%`;
    const roleTarget = job.target_role || (job.target_type === "machine" ? "owner" : "labourer");

    const { rows } = await pool.query(
      `SELECT DISTINCT ON (u.id)
              u.id AS worker_id,
              u.name,
              u.role,
              u.roles,
              u.profile_photo_url,
              u.address,
              lp.skills,
              lp.experience_years,
              CASE WHEN $3 = 'owner' THEN m.price_per_day ELSE lp.daily_wage END AS daily_wage,
              CASE WHEN $3 = 'owner' THEN COALESCE(m.avg_rating, 0) ELSE COALESCE(lp.avg_rating, 0) END AS avg_rating,
              lp.available_from,
              lp.available_until,
              CASE WHEN $3 = 'owner'
                THEN COALESCE(m.availability_dates, '{}'::date[])
                ELSE COALESCE(lp.availability_dates, '{}'::date[])
              END AS availability_dates,
              CASE WHEN $3 = 'owner' THEN m.available_from ELSE lp.available_from END AS available_from,
              CASE WHEN $3 = 'owner' THEN m.available_until ELSE lp.available_until END AS available_until,
              COALESCE(lp.latitude, m.latitude, u.latitude) AS match_latitude,
              COALESCE(lp.longitude, m.longitude, u.longitude) AS match_longitude,
              (ja.id IS NOT NULL) AS has_applied,
              ja.message AS application_message,
              jr.id AS request_id,
              jr.status AS request_status,
              CASE WHEN jr.status = 'chosen' THEN u.phone ELSE NULL END AS phone
       FROM users u
       LEFT JOIN labourer_profiles lp ON lp.user_id = u.id
       LEFT JOIN job_applications ja ON ja.job_id = $1 AND ja.labourer_id = u.id
       LEFT JOIN job_requests jr ON jr.job_id = $1 AND jr.worker_id = u.id
       LEFT JOIN machinery m ON m.owner_id = u.id AND (m.category ILIKE $4 OR m.title ILIKE $4)
       WHERE u.id != $2
         AND u.is_suspended = FALSE
         AND (
           ja.id IS NOT NULL
           OR jr.id IS NOT NULL
           OR (
             $3 = 'labourer'
             AND ('labourer' = ANY(u.roles) OR u.role = 'labourer')
             AND lp.daily_wage <= $8
             AND EXISTS (SELECT 1 FROM unnest(COALESCE(lp.skills, '{}')) s WHERE s ILIKE $4)
           )
           OR (
             $3 = 'owner'
             AND ('owner' = ANY(u.roles) OR u.role = 'owner')
             AND (m.category ILIKE $4 OR m.title ILIKE $4)
             AND m.price_per_day <= $8
             AND (cardinality(m.availability_dates) = 0 OR m.availability_dates @> ARRAY[$5]::date[])
             AND ($6::time IS NULL OR (m.available_from <= $6::time AND m.available_until >= $7::time))
           )
         )
       ORDER BY u.id, (ja.id IS NOT NULL) DESC,
                (cardinality(m.availability_dates) = 0 OR m.availability_dates @> ARRAY[$5]::date[]) DESC,
                m.avg_rating DESC`,
      [job.id, req.user.id, roleTarget, skillPattern, job.work_date, job.work_start_time, job.work_end_time, job.wage_offered]
    );

    const candidates = rows.map((candidate) => {
      const { match_latitude, match_longitude, availability_dates, ...profile } = candidate;
      const distance = haversineKm(job.match_latitude, job.match_longitude, match_latitude, match_longitude);
      const availabilityDates = (availability_dates || []).map((date) =>
        date instanceof Date
          ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
          : String(date).slice(0, 10)
      );
      const availableOnDate = !availabilityDates.length || availabilityDates.includes(String(job.work_date).slice(0, 10));
      const availableForTime =
        !job.work_start_time ||
        (profile.available_from <= job.work_start_time && profile.available_until >= job.work_end_time);
      return {
        ...profile,
        distance_km: distance,
        within_budget: profile.daily_wage != null && Number(profile.daily_wage) <= Number(job.wage_offered),
        available_on_job_date: availableOnDate,
        available_for_job_time: availableForTime,
      };
    }).sort((a, b) => {
      if (a.available_on_job_date !== b.available_on_job_date) return a.available_on_job_date ? -1 : 1;
      if (a.available_for_job_time !== b.available_for_job_time) return a.available_for_job_time ? -1 : 1;
      if (a.has_applied !== b.has_applied) return a.has_applied ? -1 : 1;
      if (a.request_status === "accepted" && b.request_status !== "accepted") return -1;
      if (b.request_status === "accepted" && a.request_status !== "accepted") return 1;
      const ratingDifference = Number(b.avg_rating || 0) - Number(a.avg_rating || 0);
      return ratingDifference || (a.distance_km ?? Infinity) - (b.distance_km ?? Infinity);
    });
    res.json({ job, candidates });
  } catch (err) {
    next(err);
  }
});

async function handleCreateRequests(req, res, next) {
  try {
    const workerIds = Array.isArray(req.body.worker_ids)
      ? req.body.worker_ids
      : req.body.worker_id
      ? [req.body.worker_id]
      : [];
    if (!workerIds.length) return res.status(400).json({ error: "worker_id or worker_ids is required" });
    const uniqueWorkerIds = [...new Set(workerIds.map(Number))];
    if (uniqueWorkerIds.some((id) => !Number.isInteger(id) || id <= 0)) {
      return res.status(400).json({ error: "worker_ids must contain positive user IDs" });
    }

    const jobRes = await pool.query("SELECT * FROM jobs WHERE id = $1 AND farmer_id = $2", [
      req.params.id,
      req.user.id,
    ]);
    if (!jobRes.rows.length) return res.status(404).json({ error: "Job not found" });
    const job = jobRes.rows[0];
    const roleTarget = job.target_role || (job.target_type === "machine" ? "owner" : "labourer");
    const matchingWorkers = await pool.query(
      `      SELECT u.id, lp.availability_dates, lp.available_from, lp.available_until
       FROM users u
       LEFT JOIN labourer_profiles lp ON lp.user_id = u.id
       WHERE u.id = ANY($1::int[])
         AND u.id != $2
         AND u.is_suspended = FALSE
         AND (
           ($3 = 'labourer'
             AND ('labourer' = ANY(u.roles) OR u.role = 'labourer')
             AND lp.daily_wage <= $8
             AND EXISTS (SELECT 1 FROM unnest(COALESCE(lp.skills, '{}')) s WHERE s ILIKE $4))
           OR
           ($3 = 'owner'
             AND ('owner' = ANY(u.roles) OR u.role = 'owner')
             AND EXISTS (
               SELECT 1 FROM machinery m
               WHERE m.owner_id = u.id
                 AND (m.category ILIKE $4 OR m.title ILIKE $4)
                 AND m.price_per_day <= $8
                 AND (cardinality(m.availability_dates) = 0 OR m.availability_dates @> ARRAY[$5]::date[])
                 AND ($6::time IS NULL OR (m.available_from <= $6::time AND m.available_until >= $7::time))
             ))
         )`,
      [uniqueWorkerIds, req.user.id, roleTarget, `%${job.required_skill}%`, job.work_date, job.work_start_time, job.work_end_time, job.wage_offered]
    );
    if (matchingWorkers.rows.length !== uniqueWorkerIds.length) {
      return res.status(400).json({ error: "Each worker must match the job requirements, offered budget, and machinery availability" });
    }
    if (roleTarget === "labourer") {
      const dateString = String(job.work_date).slice(0, 10);
      const unavailable = matchingWorkers.rows.some((worker) => {
        const dates = (worker.availability_dates || []).map((date) =>
          date instanceof Date
            ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
            : String(date).slice(0, 10)
        );
        return (
          (dates.length > 0 && !dates.includes(dateString)) ||
          (job.work_start_time &&
            (worker.available_from > job.work_start_time || worker.available_until < job.work_end_time))
        );
      });
      if (unavailable) {
        return res.status(409).json({ error: "A selected worker is not available for this job's date and time" });
      }
    }

    const limit = (job.people_needed || job.needed_count || 1) + 1;

    const countRes = await pool.query(
      "SELECT COUNT(*) FROM job_requests WHERE job_id = $1 AND status IN ('requested', 'accepted', 'chosen')",
      [job.id]
    );
    const existingCount = Number(countRes.rows[0].count);
    if (existingCount + uniqueWorkerIds.length > limit) {
      return res.status(400).json({ error: `Request limit reached (max ${limit}: needed + 1 backup)` });
    }

    const created = [];
    for (const workerId of uniqueWorkerIds) {
      const { rows } = await pool.query(
        `INSERT INTO job_requests (job_id, worker_id, status)
         VALUES ($1, $2, 'requested')
         ON CONFLICT (job_id, worker_id) DO UPDATE SET status = 'requested', updated_at = NOW()
         RETURNING *`,
        [job.id, workerId]
      );
      created.push(rows[0]);
      await createNotification(
        workerId,
        "job_request",
        `${req.user.name} sent you a work request for "${job.title}". Please accept or decline.`
      );
    }

    res.status(201).json({ request: created[0], requests: created });
  } catch (err) {
    next(err);
  }
}

router.post("/:id/request", authenticate, requireRole("farmer"), requireVerified, handleCreateRequests);
router.post("/:id/requests", authenticate, requireRole("farmer"), requireVerified, handleCreateRequests);

router.patch("/requests/:requestId", authenticate, requireRole("labourer", "owner"), async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!["accepted", "declined"].includes(status)) {
      return res.status(400).json({ error: "status must be accepted or declined" });
    }
    const { rows } = await pool.query(
      `UPDATE job_requests
       SET status = $1, updated_at = NOW()
       WHERE id = $2 AND worker_id = $3
       RETURNING *`,
      [status, req.params.requestId, req.user.id]
    );
    if (!rows.length) return res.status(404).json({ error: "Job request not found" });

    const jobRes = await pool.query("SELECT farmer_id, title FROM jobs WHERE id = $1", [rows[0].job_id]);
    if (jobRes.rows.length) {
      await createNotification(
        jobRes.rows[0].farmer_id,
        "job_response",
        `${req.user.name} ${status} your request for "${jobRes.rows[0].title}".`
      );
    }
    res.json({ request: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.patch("/:id/respond", authenticate, requireRole("labourer", "owner"), async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!["accepted", "declined"].includes(status)) {
      return res.status(400).json({ error: "status must be accepted or declined" });
    }
    const { rows } = await pool.query(
      `UPDATE job_requests
       SET status = $1, updated_at = NOW()
       WHERE job_id = $2 AND worker_id = $3
       RETURNING *`,
      [status, req.params.id, req.user.id]
    );
    if (!rows.length) return res.status(404).json({ error: "Job request not found" });

    const jobRes = await pool.query("SELECT farmer_id, title FROM jobs WHERE id = $1", [req.params.id]);
    if (jobRes.rows.length) {
      await createNotification(
        jobRes.rows[0].farmer_id,
        "job_response",
        `${req.user.name} ${status} your request for "${jobRes.rows[0].title}".`
      );
    }
    res.json({ request: rows[0] });
  } catch (err) {
    next(err);
  }
});

async function handleChooseWorkers(req, res, next) {
  const client = await pool.connect();
  try {
    const workerIds = Array.isArray(req.body.worker_ids)
      ? req.body.worker_ids
      : req.body.worker_id
      ? [req.body.worker_id]
      : [];
    if (!workerIds.length) return res.status(400).json({ error: "worker_id or worker_ids is required" });

    await client.query("BEGIN");
    const jobRes = await client.query("SELECT * FROM jobs WHERE id = $1 AND farmer_id = $2 FOR UPDATE", [
      req.params.id,
      req.user.id,
    ]);
    if (!jobRes.rows.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Job not found" });
    }
    const job = jobRes.rows[0];
    const needed = job.people_needed || job.needed_count || 1;

    const chosenCountRes = await client.query(
      "SELECT COUNT(*) FROM job_requests WHERE job_id = $1 AND status = 'chosen'",
      [job.id]
    );
    const existingChosen = Number(chosenCountRes.rows[0].count);
    if (existingChosen + workerIds.length > needed) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: `Cannot choose more than ${needed} worker(s)` });
    }

    const chosenRows = [];
    for (const workerId of workerIds) {
      const reqUpdate = await client.query(
        `UPDATE job_requests
         SET status = 'chosen', updated_at = NOW()
         WHERE job_id = $1 AND worker_id = $2 AND status = 'accepted'
         RETURNING *`,
        [job.id, workerId]
      );
      if (!reqUpdate.rows.length) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: "Worker must accept the request before being chosen" });
      }
      chosenRows.push(reqUpdate.rows[0]);
      await client.query(
        "INSERT INTO notifications (user_id, type, message) VALUES ($1, 'job_chosen', $2)",
        [workerId, `You have been chosen for "${job.title}"! You can now call the farmer.`]
      );
    }

    const totalChosen = existingChosen + chosenRows.length;
    const filled = totalChosen >= needed;
    let autoRejected = [];
    if (filled) {
      await client.query("UPDATE jobs SET status = 'filled', updated_at = NOW() WHERE id = $1", [job.id]);
      const others = await client.query(
        `UPDATE job_requests
         SET status = 'not_needed', updated_at = NOW()
         WHERE job_id = $1 AND status IN ('accepted', 'requested')
         RETURNING worker_id`,
        [job.id]
      );
      autoRejected = others.rows.map((r) => r.worker_id);
      for (const otherId of autoRejected) {
        await client.query(
          "INSERT INTO notifications (user_id, type, message) VALUES ($1, 'job_not_needed', $2)",
          [otherId, "Sorry for the inconvenience, please don't come."]
        );
      }
    }

    await client.query("COMMIT");
    res.json({ chosen: chosenRows[0], selection: { filled, chosen_ids: workerIds }, autoRejected });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    next(err);
  } finally {
    client.release();
  }
}

router.post("/:id/choose", authenticate, requireRole("farmer"), handleChooseWorkers);
router.patch("/:id/choose", authenticate, requireRole("farmer"), handleChooseWorkers);

router.post("/:id/apply", authenticate, requireRole("labourer", "owner"), requireVerified, async (req, res, next) => {
  try {
    const jobRes = await pool.query("SELECT * FROM jobs WHERE id = $1", [req.params.id]);
    if (!jobRes.rows.length) {
      return res.status(404).json({ error: "Job not found" });
    }
    const job = jobRes.rows[0];
    if (job.status !== "open") {
      return res.status(400).json({ error: "Job is no longer open" });
    }
    const userRoles = [...new Set([...(req.user.roles || []), req.user.role].filter(Boolean))];
    const requiredRole = job.target_type === "machine" || job.target_role === "owner" ? "owner" : "labourer";
    if (!userRoles.includes(requiredRole)) {
      return res.status(403).json({ error: `Only ${requiredRole}s can apply to this job` });
    }

    const { rows } = await pool.query(
      "INSERT INTO job_applications (job_id, labourer_id, message) VALUES ($1, $2, $3) RETURNING *",
      [job.id, req.user.id, req.body.message || ""]
    );
    await createNotification(
      job.farmer_id,
      "job_application",
      `${req.user.name} applied for your job "${job.title}".`
    );
    res.status(201).json({ application: rows[0] });
  } catch (err) {
    if (err.code === "23505") {
      return res.status(409).json({ error: "You have already applied to this job" });
    }
    next(err);
  }
});

router.get("/:id/applications", authenticate, requireRole("farmer"), async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT ja.*, u.name AS labourer_name, lp.skills, lp.daily_wage, lp.avg_rating
       FROM job_applications ja
       JOIN jobs j ON ja.job_id = j.id
       JOIN users u ON ja.labourer_id = u.id
       LEFT JOIN labourer_profiles lp ON lp.user_id = u.id
       WHERE ja.job_id = $1 AND j.farmer_id = $2
       ORDER BY ja.created_at DESC`,
      [req.params.id, req.user.id]
    );
    res.json({ applications: rows });
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", authenticate, requireRole("farmer"), async (req, res, next) => {
  try {
    const { rowCount } = await pool.query(
      "DELETE FROM jobs WHERE id = $1 AND farmer_id = $2",
      [req.params.id, req.user.id]
    );
    if (!rowCount) return res.status(404).json({ error: "Job not found" });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
