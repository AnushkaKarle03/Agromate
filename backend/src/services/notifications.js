import pool from "../db/pool.js";

export async function createNotification(userId, type, message) {
  await pool.query(
    "INSERT INTO notifications (user_id, type, message) VALUES ($1, $2, $3)",
    [userId, type, message]
  );
}
