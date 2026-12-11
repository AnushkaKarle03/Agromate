import { Router } from "express";
import pool from "../db/pool.js";
import { authenticate, requireRole, requireVerified } from "../middleware/auth.js";
import { createNotification } from "../services/notifications.js";

const router = Router();
router.use(authenticate, requireRole("admin"), requireVerified);

router.get("/verifications", async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, name, phone, role, is_verified, is_suspended, rejection_reason, created_at
       FROM users
       WHERE role != 'admin'
       ORDER BY is_verified ASC, created_at DESC`
    );
    res.json({ users: rows });
  } catch (err) {
    next(err);
  }
});

router.patch("/verifications/:userId", async (req, res, next) => {
  try {
    const { userId } = req.params;
    const { is_verified, rejection_reason } = req.body;
    if (typeof is_verified !== "boolean" ||
        (rejection_reason != null && (typeof rejection_reason !== "string" || rejection_reason.length > 1000))) {
      return res.status(400).json({ error: "is_verified must be a boolean and rejection_reason must be at most 1000 characters" });
    }
    const { rows } = await pool.query(
      `UPDATE users
       SET is_verified = $1,
           rejection_reason = $2,
           updated_at = NOW()
       WHERE id = $3 AND role != 'admin'
       RETURNING id, name, phone, role, is_verified, rejection_reason`,
      [is_verified, rejection_reason?.trim() || null, userId]
    );
    if (!rows.length) {
      return res.status(404).json({ error: "User not found" });
    }
    const msg = is_verified
      ? "Your AgroMate account has been verified by Admin! You can now post jobs and book services."
      : `Verification rejected: ${rejection_reason || "Please re-upload valid ID details."}`;
    await createNotification(rows[0].id, "verification", msg);
    res.json({ user: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.patch("/users/:userId/suspend", async (req, res, next) => {
  try {
    const { userId } = req.params;
    const { is_suspended } = req.body;
    if (typeof is_suspended !== "boolean") {
      return res.status(400).json({ error: "is_suspended must be a boolean" });
    }
    const { rows } = await pool.query(
      "UPDATE users SET is_suspended = $1, updated_at = NOW() WHERE id = $2 AND role != 'admin' RETURNING id, name, is_suspended",
      [is_suspended, userId]
    );
    if (!rows.length) return res.status(404).json({ error: "User not found" });
    res.json({ user: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.get("/complaints", async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT c.*, u.name AS complainant_name, u.phone AS complainant_phone,
              b.booking_date, b.status AS booking_status, b.amount
       FROM complaints c
       JOIN users u ON c.complainant_id = u.id
       JOIN bookings b ON c.booking_id = b.id
       ORDER BY c.created_at DESC`
    );
    res.json({ complaints: rows });
  } catch (err) {
    next(err);
  }
});

router.patch("/complaints/:id", async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, admin_notes, refund_payment } = req.body;
    if ((status !== undefined && !["open", "in_review", "resolved", "dismissed"].includes(status)) ||
        (admin_notes != null && (typeof admin_notes !== "string" || admin_notes.length > 5000)) ||
        (refund_payment !== undefined && typeof refund_payment !== "boolean")) {
      return res.status(400).json({ error: "Invalid complaint update" });
    }
    const { rows } = await pool.query(
      `UPDATE complaints
       SET status = COALESCE($1, status),
           admin_notes = COALESCE($2, admin_notes),
           updated_at = NOW()
       WHERE id = $3
       RETURNING *`,
      [status, admin_notes, id]
    );
    if (!rows.length) return res.status(404).json({ error: "Complaint not found" });
    if (refund_payment) {
      await pool.query(
        "UPDATE payments SET status = 'refunded', updated_at = NOW() WHERE booking_id = $1",
        [rows[0].booking_id]
      );
    }
    await createNotification(
      rows[0].complainant_id,
      "complaint",
      `Your complaint #${rows[0].id} status updated to ${rows[0].status}.`
    );
    res.json({ complaint: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.delete("/jobs/:id", async (req, res, next) => {
  try {
    const { rowCount } = await pool.query("DELETE FROM jobs WHERE id = $1", [req.params.id]);
    if (!rowCount) return res.status(404).json({ error: "Job not found" });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
