import request from "supertest";
import app from "./app.js";
import pool from "./db/pool.js";

afterAll(async () => {
  await pool.end();
});

describe("AgroMate Backend Smoke Tests", () => {
  it("GET /api/health returns 200 ok", async () => {
    const res = await request(app).get("/api/health");
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
  });

  it("GET /api/jobs returns open jobs array", async () => {
    const res = await request(app).get("/api/jobs");
    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.body.jobs)).toBe(true);
  });

  it("GET /api/labourers returns labourers array", async () => {
    const res = await request(app).get("/api/labourers");
    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.body.labourers)).toBe(true);
  });

  it("GET /api/machinery returns machinery array", async () => {
    const res = await request(app).get("/api/machinery");
    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.body.machinery)).toBe(true);
  });

  it("POST /api/jobs without auth returns 401", async () => {
    const res = await request(app).post("/api/jobs").send({ title: "Test" });
    expect(res.statusCode).toBe(401);
  });
});
