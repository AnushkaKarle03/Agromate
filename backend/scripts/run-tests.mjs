import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import "../src/config.js";

const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl) {
  throw new Error("Set TEST_DATABASE_URL to a dedicated PostgreSQL database whose name contains 'test'.");
}

let databaseName;
try {
  databaseName = decodeURIComponent(new URL(testUrl).pathname.slice(1));
} catch {
  throw new Error("TEST_DATABASE_URL must be a valid PostgreSQL connection URL.");
}
if (!/(^|[_-])test([_-]|$)/i.test(databaseName)) {
  throw new Error("Refusing to run destructive integration tests: TEST_DATABASE_URL database name must contain 'test'.");
}

const env = {
  ...process.env,
  NODE_ENV: "test",
  DATABASE_URL: testUrl,
  JWT_SECRET: "test-only-agromate-jwt-secret-not-for-deployment",
};
const migrationScript = fileURLToPath(new URL("../src/db/migrate.js", import.meta.url));
const jestScript = fileURLToPath(new URL("../node_modules/jest/bin/jest.js", import.meta.url));

for (const args of [[migrationScript], ["--experimental-vm-modules", jestScript, "--runInBand", ...process.argv.slice(2)]]) {
  const result = spawnSync(process.execPath, args, { stdio: "inherit", env });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
