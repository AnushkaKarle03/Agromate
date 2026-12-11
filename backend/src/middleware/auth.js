import jwt from "jsonwebtoken";
import pool from "../db/pool.js";
import { getJwtSecret } from "../config.js";

export function signToken(user) {
  return jwt.sign(
    { userId: user.id, role: user.role },
    getJwtSecret(),
    { expiresIn: "7d" }
  );
}

export async function authenticate(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Authentication required" });
  }
  const token = header.slice(7);
  let payload;
  try {
    payload = jwt.verify(token, getJwtSecret());
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
  try {
    const { rows } = await pool.query(
      "SELECT id, name, phone, email, role, roles, is_verified, is_suspended, preferred_language, profile_photo_url, address, farm_address, latitude, longitude, dob, gender FROM users WHERE id = $1",
      [payload.userId]
    );
    if (!rows.length) {
      return res.status(401).json({ error: "User not found" });
    }
    if (rows[0].is_suspended) {
      return res.status(403).json({ error: "Account is suspended" });
    }
    req.user = rows[0];
    return next();
  } catch (err) {
    return next(err);
  }
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    const userRoles = Array.isArray(req.user?.roles) && req.user.roles.length ? req.user.roles : [req.user?.role];
    const hasRole =
      req.user &&
      (allowedRoles.includes(req.user.role) || userRoles.some((r) => allowedRoles.includes(r)));
    if (!hasRole) {
      return res.status(403).json({ error: "Forbidden: insufficient role" });
    }
    next();
  };
}

export function requireVerified(req, res, next) {
  if (!req.user?.is_verified) {
    return res.status(403).json({
      error: "Account pending admin verification. Please upload your ID and wait for approval.",
    });
  }
  next();
}
