import { createRequire } from "node:module";
import pool from "../backend/src/db/pool.js";

const require = createRequire(new URL("../backend/package.json", import.meta.url));
const bcrypt = require("bcryptjs");

async function seed() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Demo seeding is disabled in production.");
  }
  if (process.env.AGROMATE_ALLOW_DEMO_SEED !== "true") {
    throw new Error("Set AGROMATE_ALLOW_DEMO_SEED=true to explicitly enable local demo seeding.");
  }
  const demoPassword = process.env.DEMO_PASSWORD;
  if (!demoPassword || !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{12,}$/.test(demoPassword)) {
    throw new Error("DEMO_PASSWORD must be at least 12 characters with upper/lowercase, a number, and a symbol.");
  }
  console.log("Seeding local AgroMate demo data...");
  const passHash = await bcrypt.hash(demoPassword, 12);

  const demoUsers = [
    { name: "Ramesh Patil (Farmer)", phone: "9000000001", role: "farmer", is_verified: true },
    { name: "Suresh Jadhav (Labourer)", phone: "9000000002", role: "labourer", is_verified: true },
    { name: "Anita Shinde (Labourer)", phone: "9000000003", role: "labourer", is_verified: true },
    { name: "Vikram Deshmukh (Owner)", phone: "9000000004", role: "owner", is_verified: true },
    { name: "Kiran Pawar (Pending)", phone: "9000000005", role: "labourer", is_verified: false },
  ];

  const userMap = {};
  for (const u of demoUsers) {
    let { rows } = await pool.query(
      `INSERT INTO users (name, phone, password_hash, role, roles, is_verified)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (phone) DO NOTHING
       RETURNING id, phone, role`,
      [u.name, u.phone, passHash, u.role, [u.role], u.is_verified]
    );
    if (!rows.length) {
      const existing = await pool.query("SELECT id, phone, role FROM users WHERE phone = $1", [u.phone]);
      if (!existing.rows.length || existing.rows[0].role !== u.role) {
        throw new Error(`Demo account ${u.phone} conflicts with an existing user; no existing account was changed.`);
      }
      rows = existing.rows;
    }
    userMap[u.phone] = rows[0];
  }

  await pool.query(
    `INSERT INTO labourer_profiles (user_id, skills, daily_wage, latitude, longitude, village, district, avg_rating, rating_count)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (user_id) DO UPDATE SET skills = EXCLUDED.skills, daily_wage = EXCLUDED.daily_wage`,
    [userMap["9000000002"].id, ["Harvesting", "Ploughing", "Irrigation"], 550, 19.9975, 73.7898, "Sinnar", "Nashik", 4.8, 12]
  );
  await pool.query(
    `INSERT INTO labourer_profiles (user_id, skills, daily_wage, latitude, longitude, village, district, avg_rating, rating_count)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (user_id) DO UPDATE SET skills = EXCLUDED.skills, daily_wage = EXCLUDED.daily_wage`,
    [userMap["9000000003"].id, ["Sowing", "Weeding", "Spraying"], 500, 20.011, 73.79, "Panchavati", "Nashik", 4.6, 8]
  );

  const machCount = await pool.query("SELECT COUNT(*) FROM machinery");
  if (Number(machCount.rows[0].count) === 0) {
    await pool.query(
      `INSERT INTO machinery (owner_id, title, category, description, price_per_day, price_per_hour, with_operator_option, latitude, longitude, village, district, avg_rating, rating_count)
       VALUES
       ($1, 'Mahindra 575 DI Tractor', 'Tractor', '45 HP tractor with rotavator attachment', 2200, 350, TRUE, 19.99, 73.78, 'Sinnar', 'Nashik', 4.9, 10),
       ($1, 'Swaraj Combine Harvester', 'Harvester', 'High-efficiency grain harvester for wheat & soybean', 4500, 700, TRUE, 20.02, 73.81, 'Niphad', 'Nashik', 4.7, 5)`,
      [userMap["9000000004"].id]
    );
  }

  const jobCount = await pool.query("SELECT COUNT(*) FROM jobs");
  if (Number(jobCount.rows[0].count) === 0) {
    await pool.query(
      `INSERT INTO jobs (farmer_id, title, description, required_skill, wage_offered, work_date, latitude, longitude, village, district, status)
       VALUES
       ($1, 'Onion Harvesting Team Needed', 'Need 4 workers for 3-acre onion harvest', 'Harvesting', 600, CURRENT_DATE + 2, 19.998, 73.792, 'Sinnar', 'Nashik', 'open'),
       ($1, 'Drip Irrigation Setup', 'Install drip lines for grape vineyard', 'Irrigation', 650, CURRENT_DATE + 4, 20.005, 73.801, 'Niphad', 'Nashik', 'open')`,
      [userMap["9000000001"].id]
    );
  }

  console.log("Demo data is ready. Seeded users use the local DEMO_PASSWORD setting.");
}

seed()
  .then(async () => {
    await pool.end();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error("Seed failed:", err);
    await pool.end();
    process.exit(1);
  });
