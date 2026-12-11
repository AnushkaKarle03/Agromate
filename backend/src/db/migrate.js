import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import "../config.js";
import { Pool } from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(__dirname, "../../../database/migrations");
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 1,
  connectionTimeoutMillis: 10_000,
});
const MIGRATION_LOCK_ID = 78192374;

async function hasCompleteLegacySchema(client) {
  const { rows } = await client.query(`
    SELECT
      EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'roles')
      AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'otp_codes' AND column_name = 'target')
      AND EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'job_requests')
      AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'jobs' AND column_name = 'work_start_time')
      AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'machinery' AND column_name = 'available_until')
      AS complete
  `);
  return rows[0].complete;
}

async function migrate() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required to run migrations.");

  const client = await pool.connect();
  let locked = false;
  try {
    await client.query("SELECT pg_advisory_lock($1)", [MIGRATION_LOCK_ID]);
    locked = true;
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const files = fs.readdirSync(migrationsDir).filter((file) => file.endsWith(".sql")).sort();
    const history = await client.query("SELECT filename FROM schema_migrations");
    if (history.rows.length === 0 && await hasCompleteLegacySchema(client)) {
      await client.query("BEGIN");
      for (const filename of files.filter((name) => Number(name.slice(0, 3)) <= 14)) {
        await client.query("INSERT INTO schema_migrations (filename) VALUES ($1) ON CONFLICT DO NOTHING", [filename]);
      }
      await client.query("COMMIT");
      console.info("Recognized a complete legacy AgroMate schema; recorded existing migrations without reapplying them.");
    }

    for (const filename of files) {
      const applied = await client.query("SELECT 1 FROM schema_migrations WHERE filename = $1", [filename]);
      if (applied.rowCount) continue;

      const sql = fs.readFileSync(path.join(migrationsDir, filename), "utf8");
      console.info(`Applying migration ${filename}`);
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [filename]);
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK").catch(() => {});
        throw new Error(`Migration ${filename} failed (database error ${err.code || "unknown"}).`, { cause: err });
      }
    }
    console.info("Database migrations are up to date.");
  } finally {
    if (locked) await client.query("SELECT pg_advisory_unlock($1)", [MIGRATION_LOCK_ID]).catch(() => {});
    client.release();
  }
}

migrate()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
