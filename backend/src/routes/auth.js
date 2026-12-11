import { Router } from "express";
import bcrypt from "bcryptjs";
import pool from "../db/pool.js";
import { authenticate, signToken } from "../middleware/auth.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { sendOtp } from "../services/otpSender.js";
import { normalizeCoordinates } from "../utils/location.js";
import { randomInt } from "node:crypto";

const router = Router();
const ALLOWED_ROLES = ["farmer", "labourer", "owner"];

const PHONE_REGEX = /^\d{10}$/;
const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NAME_REGEX = /^[\p{L}\p{M}\s]{2,120}$/u;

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
  if (!/^\d{6}$/.test(String(otp || "").trim())) {
    return { ok: false, status: 400, error: "OTP is required" };
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      `SELECT * FROM otp_codes
       WHERE target = $1 AND channel = $2 AND used = FALSE AND expires_at > NOW()
       ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
      [target, channel]
    );
    if (!rows.length) {
      await client.query("COMMIT");
      return { ok: false, status: 401, error: "OTP expired or not found" };
    }
    const record = rows[0];
    if (record.attempts >= 5) {
      await client.query("COMMIT");
      return { ok: false, status: 429, error: "Too many OTP attempts. Request a new OTP." };
    }
    const match = await bcrypt.compare(String(otp).trim(), record.code_hash);
    if (!match) {
      await client.query("UPDATE otp_codes SET attempts = attempts + 1 WHERE id = $1", [record.id]);
      await client.query("COMMIT");
      return { ok: false, status: 401, error: "Invalid OTP" };
    }
    await client.query("UPDATE otp_codes SET used = TRUE WHERE id = $1", [record.id]);
    await client.query("COMMIT");
    return { ok: true };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

async function findUserByContact(channel, target) {
  const col = channel === "email" ? "email" : "phone";
  const { rows } = await pool.query(`SELECT * FROM users WHERE ${col} = $1`, [target]);
  return rows[0] || null;
}

router.post("/request-otp", rateLimit({ windowMs: 60_000, max: 3 }), async (req, res, next) => {
  const client = await pool.connect().catch(next);
  if (!client) return;
  try {
    const { purpose = "login" } = req.body;
    if (!["login", "register"].includes(purpose)) {
      return res.status(400).json({ error: "purpose must be login or register" });
    }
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

    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))", [
      contact.target,
      contact.channel,
    ]);
    if (process.env.NODE_ENV !== "test") {
      const recent = await client.query(
        `SELECT id FROM otp_codes
         WHERE target = $1 AND channel = $2 AND created_at > NOW() - INTERVAL '60 seconds'
         ORDER BY created_at DESC LIMIT 1`,
        [contact.target, contact.channel]
      );
      if (recent.rows.length) {
        await client.query("ROLLBACK");
        return res.status(429).json({ error: "Please wait before requesting another OTP." });
      }
    }

    const otp = String(randomInt(100000, 1_000_000));
    const codeHash = await bcrypt.hash(otp, 8);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    await client.query(
      "INSERT INTO otp_codes (phone, target, channel, code_hash, expires_at) VALUES ($1, $2, $3, $4, $5)",
      [contact.channel === "sms" ? contact.target : null, contact.target, contact.channel, codeHash, expiresAt]
    );

    const delivery = await sendOtp({ channel: contact.channel, target: contact.target, otp });
    if (delivery.provider === "unconfigured") {
      await client.query("ROLLBACK");
      return res.status(503).json({ error: "OTP delivery is not configured for this channel." });
    }
    await client.query("COMMIT");
    res.json({
      message: delivery.delivered
        ? `OTP sent via ${delivery.provider}`
        : "Development OTP generated.",
      channel: contact.channel,
      delivered: delivery.delivered,
      devOtp: process.env.NODE_ENV === "test" ? otp : undefined,
    });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

router.post("/register", async (req, res, next) => {
  try {
    const { name, password, role, otp, preferred_language, dob, phone, email } = req.body;
    if (!name || !password || !role || !otp) {
      return res.status(400).json({ error: "name, password, role, and otp are required" });
    }
    if (!NAME_REGEX.test(String(name).trim())) {
      return res.status(400).json({ error: "Name must contain only letters and spaces (min 2 characters)" });
    }
    if (dob !== undefined && dob !== null && dob !== "") {
      const age = calculateAge(dob);
      if (age === null || age < 14) {
        return res.status(400).json({ error: "Age must be at least 14 years old" });
      }
    }
    if (phone !== undefined && phone !== null && phone !== "" && !PHONE_REGEX.test(String(phone).trim())) {
      return res.status(400).json({ error: "Phone number must be exactly 10 digits" });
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
    const phoneVal = contact.channel === "sms" ? contact.target : (phone ? String(phone).trim() : null);
    const emailVal = contact.channel === "email" ? contact.target : (email ? String(email).trim().toLowerCase() : null);

    const { rows } = await pool.query(
      `INSERT INTO users (name, phone, email, password_hash, role, roles, preferred_language, dob, is_verified)
       VALUES ($1, $2, $3, $4, $5, $6::text[], $7, $8::date, TRUE)
       RETURNING id, name, phone, email, role, roles, is_verified, preferred_language, dob, created_at`,
      [name.trim(), phoneVal, emailVal, passwordHash, role, [role], preferred_language || "en", dob || null]
    );
    const user = { ...rows[0], age: calculateAge(rows[0].dob) };
    if (role === "labourer") {
      await pool.query("INSERT INTO labourer_profiles (user_id) VALUES ($1) ON CONFLICT DO NOTHING", [user.id]);
    }
    const token = signToken(user);
    res.status(201).json({ token, user });
  } catch (err) {
    next(err);
  }
});

router.post("/verify-otp", rateLimit({ windowMs: 15 * 60_000, max: 10 }), async (req, res, next) => {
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

router.post("/login", rateLimit({ windowMs: 15 * 60_000, max: 10 }), async (req, res, next) => {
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

function calculateAge(dob) {
  if (!dob) return null;
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
    age--;
  }
  return age >= 0 ? age : null;
}

router.get("/me", authenticate, (req, res) => {
  res.json({ user: { ...req.user, age: calculateAge(req.user.dob) } });
});

router.patch("/profile", authenticate, async (req, res, next) => {
  try {
    const {
      name,
      phone,
      email,
      preferred_language,
      profile_photo_url,
      role,
      roles,
      address,
      farm_address,
      latitude,
      longitude,
      dob,
      gender,
    } = req.body;
    let coordinates;
    try {
      coordinates = normalizeCoordinates(latitude, longitude);
    } catch (err) {
      return res.status(err.status || 400).json({ error: err.message });
    }

    if (name !== undefined && !NAME_REGEX.test(String(name).trim())) {
      return res.status(400).json({ error: "Name must contain only letters and spaces (min 2 characters)" });
    }
    if (phone !== undefined) {
      if (!phone || !PHONE_REGEX.test(String(phone).trim())) {
        return res.status(400).json({ error: "Phone number is required and must be exactly 10 digits" });
      }
    }
    if (email !== undefined && email !== null && email !== "" && !EMAIL_REGEX.test(String(email).trim())) {
      return res.status(400).json({ error: "Invalid email format" });
    }
    if (dob !== undefined && dob !== null && dob !== "") {
      const age = calculateAge(dob);
      if (age === null || age < 14) {
        return res.status(400).json({ error: "Age must be at least 14 years old" });
      }
    }
    if (role !== undefined && req.user.role !== "admin" && !ALLOWED_ROLES.includes(role)) {
      return res.status(400).json({ error: "role must be farmer, labourer, or owner" });
    }
    if (roles !== undefined && req.user.role !== "admin") {
      if (!Array.isArray(roles) || roles.length === 0 || !roles.every((r) => ALLOWED_ROLES.includes(r))) {
        return res.status(400).json({ error: "roles must be a non-empty array of farmer, labourer, or owner" });
      }
    }

    const cleanName = name !== undefined ? name.trim() : null;
    const cleanPhone = phone !== undefined ? (phone ? String(phone).trim() : null) : undefined;
    const cleanEmail = email !== undefined ? (email ? String(email).trim().toLowerCase() : null) : undefined;

    if (cleanPhone) {
      const dup = await pool.query("SELECT id FROM users WHERE phone = $1 AND id != $2", [cleanPhone, req.user.id]);
      if (dup.rows.length) return res.status(409).json({ error: "Phone number already in use" });
    }
    if (cleanEmail) {
      const dup = await pool.query("SELECT id FROM users WHERE email = $1 AND id != $2", [cleanEmail, req.user.id]);
      if (dup.rows.length) return res.status(409).json({ error: "Email already in use" });
    }

    const nextRoles =
      req.user.role === "admin"
        ? ["admin"]
        : Array.isArray(roles) && roles.length
        ? [...new Set(roles)]
        : role
        ? [...new Set([...(req.user.roles || [req.user.role]), role])]
        : null;
    const nextRole =
      req.user.role === "admin"
        ? "admin"
        : role || (nextRoles && !nextRoles.includes(req.user.role) ? nextRoles[0] : null);

    const { rows } = await pool.query(
      `UPDATE users
       SET name = COALESCE($1, name),
           phone = CASE WHEN $2::boolean THEN $3 ELSE phone END,
           email = CASE WHEN $4::boolean THEN $5 ELSE email END,
           preferred_language = COALESCE($6, preferred_language),
           profile_photo_url = COALESCE($7, profile_photo_url),
           role = COALESCE($8, role),
           roles = COALESCE($9::text[], roles),
           address = COALESCE($10, address),
           farm_address = COALESCE($11, farm_address),
           latitude = COALESCE($12, latitude),
           longitude = COALESCE($13, longitude),
           dob = COALESCE($14::date, dob),
           gender = COALESCE($15, gender),
           updated_at = NOW()
       WHERE id = $16
       RETURNING id, name, phone, email, role, roles, is_verified, preferred_language, profile_photo_url, address, farm_address, latitude, longitude, dob, gender`,
      [
        cleanName,
        cleanPhone !== undefined,
        cleanPhone ?? null,
        cleanEmail !== undefined,
        cleanEmail ?? null,
        preferred_language || null,
        profile_photo_url ?? null,
        nextRole,
        nextRoles,
        address ?? null,
        farm_address ?? null,
        coordinates.latitude,
        coordinates.longitude,
        dob || null,
        gender ?? null,
        req.user.id,
      ]
    );

    const updated = rows[0];
    if ((updated.roles || [updated.role]).includes("labourer")) {
      await pool.query("INSERT INTO labourer_profiles (user_id) VALUES ($1) ON CONFLICT DO NOTHING", [updated.id]);
    }
    res.json({ user: { ...updated, age: calculateAge(updated.dob) } });
  } catch (err) {
    next(err);
  }
});

router.get("/users/:id/public", async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, name, role, roles, preferred_language, is_verified, profile_photo_url, address, farm_address, dob, gender
       FROM users
       WHERE id = $1 AND is_suspended = FALSE`,
      [req.params.id]
    );
    if (!rows.length) {
      return res.status(404).json({ error: "User not found" });
    }
    const u = rows[0];
    const userRoles = [...new Set([...(Array.isArray(u.roles) ? u.roles : []), u.role].filter(Boolean))];
    const publicProfile = {
      id: u.id,
      name: u.name,
      role: u.role,
      roles: userRoles,
      preferred_language: u.preferred_language,
      is_verified: u.is_verified,
      profile_photo_url: u.profile_photo_url,
      address: u.address,
      farm_address: u.farm_address,
      gender: u.gender,
      age: calculateAge(u.dob),
    };

    if (userRoles.includes("labourer")) {
      const lp = await pool.query(
        `SELECT skills, experience_years, daily_wage, availability_dates,
                village, district, avg_rating, rating_count
         FROM labourer_profiles WHERE user_id = $1`,
        [u.id]
      );
      publicProfile.labourer_profile = lp.rows[0]
        ? {
            ...lp.rows[0],
            availability_dates: (lp.rows[0].availability_dates || []).map((date) =>
              date instanceof Date
                ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
                : String(date).slice(0, 10)
            ),
          }
        : null;
    }
    if (userRoles.includes("owner")) {
      const mach = await pool.query(
        "SELECT id, title, category, price_per_day, with_operator_option, village, district, avg_rating FROM machinery WHERE owner_id = $1 ORDER BY created_at DESC",
        [u.id]
      );
      publicProfile.machinery = mach.rows;
    }

    res.json({ profile: publicProfile });
  } catch (err) {
    next(err);
  }
});

export default router;
