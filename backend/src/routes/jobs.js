import { Router } from "express";
import pool from "../db/pool.js";
import { authenticate, requireRole, requireVerified } from "../middleware/auth.js";
import { createNotification } from "../services/notifications.js";

const router = Router();

router.get("/", async (req, res, next) => {
  try {
    const { skill, status, district } = req.query;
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

    const { rows } = await pool.query(
      `SELECT j.*, u.name AS farmer_name, u.phone AS farmer_phone
       FROM jobs j
       JOIN users u ON j.farmer_id = u.id
       WHERE ${conditions.join(" AND ")}
       ORDER BY j.work_date ASC, j.created_at DESC`,
      params
    );
    res.json({ jobs: rows });
  } catch (err) {
    next(err);
  }
});

router.get("/my", authenticate, requireRole("farmer"), async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT j.*,
        (SELECT COUNT(*) FROM job_applications ja WHERE ja.job_id = j.id) AS application_count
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

router.post("/", authenticate, requireRole("farmer"), requireVerified, async (req, res, next) => {
  try {
    const { title, description, required_skill, wage_offered, work_date, latitude, longitude, village, district } = req.body;
    if (!title || !required_skill || wage_offered == null || !work_date) {
      return res.status(400).json({ error: "title, required_skill, wage_offered, and work_date are required" });
    }
    const { rows } = await pool.query(
      `INSERT INTO jobs (farmer_id, title, description, required_skill, wage_offered, work_date, latitude, longitude, village, district)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       RETURNING *`,
      [
        req.user.id, title.trim(), description || "", required_skill.trim(),
        Number(wage_offered), work_date, latitude ?? null, longitude ?? null,
        village || null, district || null,
      ]
    );
    res.status(201).json({ job: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.post("/:id/apply", authenticate, requireRole("labourer"), requireVerified, async (req, res, next) => {
  try {
    const jobRes = await pool.query("SELECT * FROM jobs WHERE id = $1", [req.params.id]);
    if (!jobRes.rows.length) {
      return res.status(404).json({ error: "Job not found" });
    }
    const job = jobRes.rows[0];
    if (job.status !== "open") {
      return res.status(400).json({ error: "Job is no longer open" });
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
      `SELECT ja.*, u.name AS labourer_name, u.phone AS labourer_phone, lp.skills, lp.daily_wage, lp.avg_rating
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
