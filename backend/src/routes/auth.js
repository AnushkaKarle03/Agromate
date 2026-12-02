import { Router } from "express";
import bcrypt from "bcryptjs";
import pool from "../db/pool.js";
import { authenticate, signToken } from "../middleware/auth.js";
import { sendOtp } from "../services/otpSender.js";

const router = Router();
const ALLOWED_ROLES = ["farmer", "labourer", "owner"];

const PHONE_REGEX = /^\d{10}$/;
const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NAME_REGEX = /^[A-Za-z\s]{2,120}$/;

function resolveContact({ channel, phone, email }) {
  const chosen = channel || (email && !phone ? "email" : "sms");
  if (chosen === "email") {
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!EMAIL_REGEX.test(cleanEmail)) {
      return { error: "Invalid email format" };
    }
    return { channel: "email", target: cleanEmail };
  }
  const cleanPhone = String(phone || "").trim();
  if (!PHONE_REGEX.test(cleanPhone)) {
    return { error: "Phone number must be exactly 10 digits" };
  }
  return { channel: "sms", target: cleanPhone };
}

async function verifyOtpCode(target, channel, otp) {
  if (!otp) {
    return { ok: false, status: 400, error: "OTP is required" };
  }
  const { rows } = await pool.query(
    `SELECT * FROM otp_codes
     WHERE target = $1 AND channel = $2 AND used = FALSE AND expires_at > NOW()
     ORDER BY created_at DESC LIMIT 1`,
    [target, channel]
  );
  if (!rows.length) {
    return { ok: false, status: 401, error: "OTP expired or not found" };
  }
  const record = rows[0];
  if (record.attempts >= 5) {
    return { ok: false, status: 429, error: "Too many OTP attempts. Request a new OTP." };
  }
  const match = await bcrypt.compare(String(otp).trim(), record.code_hash);
  if (!match) {
    await pool.query("UPDATE otp_codes SET attempts = attempts + 1 WHERE id = $1", [record.id]);
    return { ok: false, status: 401, error: "Invalid OTP" };
  }
  await pool.query("UPDATE otp_codes SET used = TRUE WHERE id = $1", [record.id]);
  return { ok: true };
}

async function findUserByContact(channel, target) {
  const col = channel === "email" ? "email" : "phone";
  const { rows } = await pool.query(`SELECT * FROM users WHERE ${col} = $1`, [target]);
  return rows[0] || null;
}

router.post("/request-otp", async (req, res, next) => {
  try {
    const { purpose = "login" } = req.body;
    const contact = resolveContact(req.body);
    if (contact.error) {
      return res.status(400).json({ error: contact.error });
    }

    const existing = await findUserByContact(contact.channel, contact.target);
    if (purpose === "register" && existing) {
      return res.status(409).json({
        error: contact.channel === "email" ? "Email already registered" : "Phone number already registered",
      });
    }
    if (purpose === "login" && !existing) {
      return res.status(404).json({
        error: contact.channel === "email" ? "No account found for this email" : "No account found for this phone number",
      });
    }

    const otp = String(Math.floor(100000 + Math.random() * 900000));
    const codeHash = await bcrypt.hash(otp, 8);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    await pool.query(
      "INSERT INTO otp_codes (phone, target, channel, code_hash, expires_at) VALUES ($1, $2, $3, $4, $5)",
      [contact.channel === "sms" ? contact.target : null, contact.target, contact.channel, codeHash, expiresAt]
    );

    const delivery = await sendOtp({ channel: contact.channel, target: contact.target, otp });
    res.json({
      message: delivery.delivered
        ? `OTP sent via ${delivery.provider}`
        : `OTP generated via dev console (${contact.channel.toUpperCase()})`,
      channel: contact.channel,
      target: contact.target,
      delivered: delivery.delivered,
      devOtp: process.env.NODE_ENV === "test" ? otp : undefined,
    });
  } catch (err) {
    next(err);
  }
});

router.post("/register", async (req, res, next) => {
  try {
    const { name, password, role, otp, preferred_language } = req.body;
    if (!name || !password || !role || !otp) {
      return res.status(400).json({ error: "name, password, role, and otp are required" });
    }
    if (!NAME_REGEX.test(String(name).trim())) {
      return res.status(400).json({ error: "Name must contain only letters and spaces (min 2 characters)" });
    }
    const contact = resolveContact(req.body);
    if (contact.error) {
      return res.status(400).json({ error: contact.error });
    }
    if (!PASSWORD_REGEX.test(password)) {
      return res.status(400).json({
        error: "Password must be at least 8 characters with 1 uppercase, 1 lowercase, 1 number, and 1 special character",
      });
    }
    if (!ALLOWED_ROLES.includes(role)) {
      return res.status(400).json({ error: "role must be farmer, labourer, or owner" });
    }

    const existing = await findUserByContact(contact.channel, contact.target);
    if (existing) {
      return res.status(409).json({
        error: contact.channel === "email" ? "Email already registered" : "Phone number already registered",
      });
    }

    const otpCheck = await verifyOtpCode(contact.target, contact.channel, otp);
    if (!otpCheck.ok) {
      return res.status(otpCheck.status).json({ error: otpCheck.error });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const phoneVal = contact.channel === "sms" ? contact.target : null;
    const emailVal = contact.channel === "email" ? contact.target : null;

    const { rows } = await pool.query(
      `INSERT INTO users (name, phone, email, password_hash, role, preferred_language)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, name, phone, email, role, is_verified, preferred_language, created_at`,
      [name.trim(), phoneVal, emailVal, passwordHash, role, preferred_language || "en"]
    );
    const user = rows[0];
    if (role === "labourer") {
      await pool.query("INSERT INTO labourer_profiles (user_id) VALUES ($1) ON CONFLICT DO NOTHING", [user.id]);
    }
    const token = signToken(user);
    res.status(201).json({ token, user });
  } catch (err) {
    next(err);
  }
});

router.post("/verify-otp", async (req, res, next) => {
  try {
    const { otp } = req.body;
    const contact = resolveContact(req.body);
    if (contact.error) {
      return res.status(400).json({ error: contact.error });
    }

    const otpCheck = await verifyOtpCode(contact.target, contact.channel, otp);
    if (!otpCheck.ok) {
      return res.status(otpCheck.status).json({ error: otpCheck.error });
    }

    const user = await findUserByContact(contact.channel, contact.target);
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }
    if (user.is_suspended) {
      return res.status(403).json({ error: "Account is suspended" });
    }
    const { password_hash: _, ...safeUser } = user;
    const token = signToken(safeUser);
    res.json({ token, user: safeUser });
  } catch (err) {
    next(err);
  }
});

router.post("/login", async (req, res, next) => {
  try {
    const { password } = req.body;
    if (!password) {
      return res.status(400).json({ error: "password is required" });
    }
    const contact = resolveContact(req.body);
    if (contact.error) {
      return res.status(400).json({ error: contact.error });
    }
    const user = await findUserByContact(contact.channel, contact.target);
    if (!user || !user.password_hash) {
      return res.status(401).json({ error: "Invalid credentials" });
    }
    if (user.is_suspended) {
      return res.status(403).json({ error: "Account is suspended" });
    }
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: "Invalid credentials" });
    }
    const token = signToken(user);
    const { password_hash: _, ...safeUser } = user;
    res.json({ token, user: safeUser });
  } catch (err) {
    next(err);
  }
});

router.get("/me", authenticate, (req, res) => {
  res.json({ user: req.user });
});

router.patch("/profile", authenticate, async (req, res, next) => {
  try {
    const { name, preferred_language, profile_photo_url, id_document_url } = req.body;
    const { rows } = await pool.query(
      `UPDATE users
       SET name = COALESCE($1, name),
           preferred_language = COALESCE($2, preferred_language),
           profile_photo_url = COALESCE($3, profile_photo_url),
           id_document_url = COALESCE($4, id_document_url),
           updated_at = NOW()
       WHERE id = $5
       RETURNING id, name, phone, email, role, is_verified, preferred_language, profile_photo_url, id_document_url`,
      [name, preferred_language, profile_photo_url, id_document_url, req.user.id]
    );
    res.json({ user: rows[0] });
  } catch (err) {
    next(err);
  }
});

export default router;
