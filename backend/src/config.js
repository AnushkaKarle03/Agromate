import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

dotenv.config({ path: path.join(backendDir, ".env"), quiet: true });

export function getFrontendOrigins() {
  const configured = process.env.FRONTEND_ORIGIN || (process.env.NODE_ENV === "production" ? "" : "http://localhost:5173");
  const origins = configured
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  return origins.map((origin) => {
    const parsed = new URL(origin);
    if (!["http:", "https:"].includes(parsed.protocol) || parsed.pathname !== "/" || parsed.search || parsed.hash) {
      throw new Error("FRONTEND_ORIGIN must contain only HTTP(S) origins.");
    }
    return parsed.origin;
  });
}

export function validateProductionConfig() {
  if (process.env.NODE_ENV !== "production") return;

  const missing = ["DATABASE_URL", "JWT_SECRET", "FRONTEND_ORIGIN"].filter(
    (key) => !process.env[key]?.trim()
  );
  if (missing.length) {
    throw new Error(`Missing required production environment variables: ${missing.join(", ")}`);
  }
  if (process.env.JWT_SECRET.length < 32) {
    throw new Error("JWT_SECRET must be at least 32 characters in production.");
  }
  try {
    getFrontendOrigins();
  } catch {
    throw new Error("FRONTEND_ORIGIN must contain one or more valid HTTP(S) origins.");
  }
}

export function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (process.env.NODE_ENV === "test" && !secret) return "test-only-agromate-jwt-secret-not-for-deployment";
  if (!secret) throw new Error("JWT_SECRET is required.");
  if (process.env.NODE_ENV === "production" && secret.length < 32) {
    throw new Error("JWT_SECRET must be at least 32 characters in production.");
  }
  return secret;
}
