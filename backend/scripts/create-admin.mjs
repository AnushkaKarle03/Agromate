import bcrypt from "bcryptjs";
import pool from "../src/db/pool.js";

async function createFirstAdmin() {
  const { ADMIN_NAME: name, ADMIN_PHONE: phone, ADMIN_EMAIL: email, ADMIN_PASSWORD: password } = process.env;
  if (!name || !/^[\p{L}\p{M}\s]{2,120}$/u.test(name.trim())) {
    throw new Error("ADMIN_NAME must contain 2–120 letters and spaces.");
  }
  if (!phone || !/^\d{10}$/.test(phone)) throw new Error("ADMIN_PHONE must contain exactly 10 digits.");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("ADMIN_EMAIL must be a valid email address.");
  if (!password || !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{12,}$/.test(password)) {
    throw new Error("ADMIN_PASSWORD must be at least 12 characters with upper/lowercase, a number, and a symbol.");
  }

  const existingAdmin = await pool.query("SELECT 1 FROM users WHERE role = 'admin' LIMIT 1");
  if (existingAdmin.rows.length) throw new Error("An administrator already exists; refusing to create another.");

  const hash = await bcrypt.hash(password, 12);
  await pool.query(
    `INSERT INTO users (name, phone, email, password_hash, role, roles, is_verified)
     VALUES ($1, $2, $3, $4, 'admin', ARRAY['admin']::text[], TRUE)`,
    [name.trim(), phone, email?.trim().toLowerCase() || null, hash]
  );
  console.info("The first AgroMate administrator was created.");
}

createFirstAdmin()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
