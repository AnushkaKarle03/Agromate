import "../config.js";
import { Pool } from "pg";

const max = Number(process.env.PG_POOL_MAX || 10);
if (!Number.isInteger(max) || max < 1 || max > 50) {
  throw new Error("PG_POOL_MAX must be an integer between 1 and 50.");
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
  keepAlive: true,
});

export default pool;
