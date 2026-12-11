import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import pool from "./db/pool.js";
import { getFrontendOrigins, validateProductionConfig } from "./config.js";
import { rateLimit } from "./middleware/rateLimit.js";
import authRoutes from "./routes/auth.js";
import adminRoutes from "./routes/admin.js";
import labourerRoutes from "./routes/labourers.js";
import machineryRoutes from "./routes/machinery.js";
import jobRoutes from "./routes/jobs.js";
import bookingRoutes from "./routes/bookings.js";
import paymentRoutes from "./routes/payments.js";
import complaintRoutes from "./routes/complaints.js";
import notificationRoutes from "./routes/notifications.js";

const app = express();
validateProductionConfig();
const allowedOrigins = getFrontendOrigins();

if (process.env.NODE_ENV === "production") app.set("trust proxy", 1);
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(new URL(origin).origin)) return callback(null, true);
      return callback(Object.assign(new Error("Origin is not allowed by CORS"), { status: 403 }));
    },
  })
);
app.use(helmet());
if (process.env.NODE_ENV !== "test") {
  app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));
}
app.use(express.json({ limit: "100kb" }));
app.use("/api", rateLimit({ windowMs: 60_000, max: 120 }));

app.get("/api/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.status(200).json({ status: "ok" });
  } catch {
    res.status(503).json({ status: "error", error: "Database unavailable" });
  }
});

app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/labourers", labourerRoutes);
app.use("/api/machinery", machineryRoutes);
app.use("/api/jobs", jobRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/complaints", complaintRoutes);
app.use("/api/notifications", notificationRoutes);

app.use((req, res) => {
  res.status(404).json({ error: "Not found" });
});

// Centralized error handler
app.use((err, req, res, _next) => {
  const status = Number.isInteger(err.status) && err.status >= 400 && err.status < 500 ? err.status : 500;
  if (status >= 500) {
    console.error("Request failed", { method: req.method, path: req.path, status, code: err.code });
  }
  res.status(status).json({
    error: status === 500 ? "Internal server error" : err.message || "Request failed",
  });
});

export default app;

if (process.env.NODE_ENV !== "test") {
  const port = Number(process.env.PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be a valid TCP port.");
  }
  app.listen(port, "0.0.0.0", () => {
    console.info(`AgroMate API listening on port ${port}`);
  });
}
