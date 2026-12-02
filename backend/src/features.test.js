import request from "supertest";
import bcrypt from "bcryptjs";
import app from "./app.js";
import pool from "./db/pool.js";

const FARMER_PHONE = "9990000001";
const LABOURER_PHONE = "9990000002";
const PENDING_PHONE = "9990000003";
const ADMIN_PHONE = "9990000000";
const UNVERIFIED_ADMIN_PHONE = "9990000009";
const PASS = "Agro@2026";

let farmerToken;
let labourerToken;
let pendingToken;
let adminToken;
let unverifiedAdminToken;
let farmerId;
let labourerId;
let pendingId;
let jobId;
let bookingId;

async function cleanup() {
  await pool.query("DELETE FROM otp_codes WHERE target IN ($1,$2,$3,$4,$5)", [
    FARMER_PHONE,
    LABOURER_PHONE,
    PENDING_PHONE,
    ADMIN_PHONE,
    UNVERIFIED_ADMIN_PHONE,
  ]);
  await pool.query("DELETE FROM users WHERE phone IN ($1,$2,$3,$4,$5)", [
    FARMER_PHONE,
    LABOURER_PHONE,
    PENDING_PHONE,
    ADMIN_PHONE,
    UNVERIFIED_ADMIN_PHONE,
  ]);
}

beforeAll(async () => {
  await cleanup();
  const hash = await bcrypt.hash(PASS, 8);

  const fRes = await pool.query(
    "INSERT INTO users (name, phone, password_hash, role, is_verified) VALUES ('Test Farmer', $1, $2, 'farmer', TRUE) RETURNING id",
    [FARMER_PHONE, hash]
  );
  farmerId = fRes.rows[0].id;

  const lRes = await pool.query(
    "INSERT INTO users (name, phone, password_hash, role, is_verified) VALUES ('Test Labourer', $1, $2, 'labourer', TRUE) RETURNING id",
    [LABOURER_PHONE, hash]
  );
  labourerId = lRes.rows[0].id;
  await pool.query(
    "INSERT INTO labourer_profiles (user_id, skills, daily_wage, latitude, longitude, village, district) VALUES ($1, $2, 450, 19.9975, 73.7898, 'Sinnar', 'Nashik')",
    [labourerId, ["Harvesting", "Sowing"]]
  );

  const pRes = await pool.query(
    "INSERT INTO users (name, phone, password_hash, role, is_verified) VALUES ('Pending User', $1, $2, 'farmer', FALSE) RETURNING id",
    [PENDING_PHONE, hash]
  );
  pendingId = pRes.rows[0].id;

  await pool.query(
    "INSERT INTO users (name, phone, password_hash, role, is_verified) VALUES ('Test Admin', $1, $2, 'admin', TRUE)",
    [ADMIN_PHONE, hash]
  );

  await pool.query(
    "INSERT INTO users (name, phone, password_hash, role, is_verified) VALUES ('Unverified Admin', $1, $2, 'admin', FALSE)",
    [UNVERIFIED_ADMIN_PHONE, hash]
  );

  const login = async (phone) =>
    (await request(app).post("/api/auth/login").send({ channel: "sms", phone, password: PASS })).body.token;

  farmerToken = await login(FARMER_PHONE);
  labourerToken = await login(LABOURER_PHONE);
  pendingToken = await login(PENDING_PHONE);
  adminToken = await login(ADMIN_PHONE);
  unverifiedAdminToken = await login(UNVERIFIED_ADMIN_PHONE);
});

afterAll(async () => {
  await cleanup();
  await pool.end();
});

describe("Remaining Integration Test Cases (Items 1–12)", () => {
  it("1. Locks OTP after 5 failed attempts (429)", async () => {
    const reqRes = await request(app)
      .post("/api/auth/request-otp")
      .send({ channel: "sms", phone: FARMER_PHONE, purpose: "login" });
    expect(reqRes.statusCode).toBe(200);

    for (let i = 0; i < 5; i++) {
      const bad = await request(app)
        .post("/api/auth/verify-otp")
        .send({ channel: "sms", phone: FARMER_PHONE, otp: "000000" });
      expect(bad.statusCode).toBe(401);
    }

    const locked = await request(app)
      .post("/api/auth/verify-otp")
      .send({ channel: "sms", phone: FARMER_PHONE, otp: reqRes.body.devOtp });
    expect(locked.statusCode).toBe(429);
  });

  it("2. Rejects expired OTP and reused OTP (401)", async () => {
    const hash = await bcrypt.hash("123456", 8);
    await pool.query(
      "INSERT INTO otp_codes (phone, target, channel, code_hash, expires_at) VALUES ($1, $1, 'sms', $2, NOW() - INTERVAL '10 minutes')",
      [PENDING_PHONE, hash]
    );
    const expRes = await request(app)
      .post("/api/auth/verify-otp")
      .send({ channel: "sms", phone: PENDING_PHONE, otp: "123456" });
    expect(expRes.statusCode).toBe(401);

    const fresh = await request(app)
      .post("/api/auth/request-otp")
      .send({ channel: "sms", phone: LABOURER_PHONE, purpose: "login" });
    const first = await request(app)
      .post("/api/auth/verify-otp")
      .send({ channel: "sms", phone: LABOURER_PHONE, otp: fresh.body.devOtp });
    expect(first.statusCode).toBe(200);

    const reuse = await request(app)
      .post("/api/auth/verify-otp")
      .send({ channel: "sms", phone: LABOURER_PHONE, otp: fresh.body.devOtp });
    expect(reuse.statusCode).toBe(401);
  });

  it("3 & 4. Blocks non-admin from admin endpoints (403) and lets admin approve pending user (200)", async () => {
    const forbid = await request(app)
      .get("/api/admin/verifications")
      .set("Authorization", `Bearer ${farmerToken}`);
    expect(forbid.statusCode).toBe(403);

    const approve = await request(app)
      .patch(`/api/admin/verifications/${pendingId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ is_verified: true });
    expect(approve.statusCode).toBe(200);
    expect(approve.body.user.is_verified).toBe(true);

    const postAfter = await request(app)
      .post("/api/jobs")
      .set("Authorization", `Bearer ${pendingToken}`)
      .send({
        title: "Approved Farmer Job",
        required_skill: "Harvesting",
        wage_offered: 500,
        work_date: "2026-12-20",
      });
    expect(postAfter.statusCode).toBe(201);
    jobId = postAfter.body.job.id;
  });

  it("5. Prevents duplicate job application by same labourer (409)", async () => {
    const first = await request(app)
      .post(`/api/jobs/${jobId}/apply`)
      .set("Authorization", `Bearer ${labourerToken}`)
      .send({ message: "Available" });
    expect(first.statusCode).toBe(201);

    const dup = await request(app)
      .post(`/api/jobs/${jobId}/apply`)
      .set("Authorization", `Bearer ${labourerToken}`)
      .send({ message: "Applying again" });
    expect(dup.statusCode).toBe(409);
  });

  it("6 & 7. Handles booking lifecycle and blocks double-booking on same date (409)", async () => {
    const create1 = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({
        provider_id: labourerId,
        booking_type: "labourer",
        booking_date: "2026-12-25",
        amount: 450,
      });
    expect(create1.statusCode).toBe(201);
    bookingId = create1.body.booking.id;

    const accept1 = await request(app)
      .patch(`/api/bookings/${bookingId}/status`)
      .set("Authorization", `Bearer ${labourerToken}`)
      .send({ status: "accepted" });
    expect(accept1.statusCode).toBe(200);
    expect(accept1.body.booking.status).toBe("accepted");

    // Second farmer tries to book same labourer on same date -> 409
    const doubleBook = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${pendingToken}`)
      .send({
        provider_id: labourerId,
        booking_type: "labourer",
        booking_date: "2026-12-25",
        amount: 450,
      });
    expect(doubleBook.statusCode).toBe(409);

    // Notifications created
    const notifRes = await request(app)
      .get("/api/notifications")
      .set("Authorization", `Bearer ${farmerToken}`);
    expect(notifRes.statusCode).toBe(200);
    expect(notifRes.body.notifications.length).toBeGreaterThan(0);
  });

  it("8 & 9. Enforces completed-only rating (400) and prevents duplicate rating (409)", async () => {
    const earlyRate = await request(app)
      .post(`/api/bookings/${bookingId}/rating`)
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({ score: 5, comment: "Too early" });
    expect(earlyRate.statusCode).toBe(400);

    const complete = await request(app)
      .patch(`/api/bookings/${bookingId}/status`)
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({ status: "completed" });
    expect(complete.statusCode).toBe(200);

    const rateOk = await request(app)
      .post(`/api/bookings/${bookingId}/rating`)
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({ score: 5, comment: "Great work" });
    expect(rateOk.statusCode).toBe(201);

    const rateDup = await request(app)
      .post(`/api/bookings/${bookingId}/rating`)
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({ score: 4, comment: "Duplicate" });
    expect(rateDup.statusCode).toBe(409);
  });

  it("10 & 11. Records payment (paid) and lets admin resolve complaint with refund", async () => {
    const payRes = await request(app)
      .post("/api/payments")
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({ booking_id: bookingId, method: "razorpay", amount: 450 });
    expect(payRes.statusCode).toBe(201);
    expect(payRes.body.payment.status).toBe("paid");

    const compRes = await request(app)
      .post("/api/complaints")
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({ booking_id: bookingId, category: "dispute", description: "Delayed arrival" });
    expect(compRes.statusCode).toBe(201);

    const resolveRes = await request(app)
      .patch(`/api/admin/complaints/${compRes.body.complaint.id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "resolved", admin_notes: "Refunded", refund_payment: true });
    expect(resolveRes.statusCode).toBe(200);
    expect(resolveRes.body.complaint.status).toBe("resolved");

    const payCheck = await pool.query("SELECT status FROM payments WHERE booking_id = $1", [bookingId]);
    expect(payCheck.rows[0].status).toBe("refunded");
  });

  it("12. Filters labourers by skill, max_wage, and geo radius_km", async () => {
    const res = await request(app)
      .get("/api/labourers?skill=Harvesting&max_wage=500&lat=20.0&lng=73.8&radius_km=15");
    expect(res.statusCode).toBe(200);
    expect(res.body.labourers.some((l) => l.user_id === labourerId)).toBe(true);
  });

  it("13. Blocks unverified admin from admin dashboard (403)", async () => {
    const res = await request(app)
      .get("/api/admin/verifications")
      .set("Authorization", `Bearer ${unverifiedAdminToken}`);
    expect(res.statusCode).toBe(403);
  });

  it("14. Admin lists verifications, views complaints, deletes fake job, and suspends user", async () => {
    const listUsers = await request(app)
      .get("/api/admin/verifications")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(listUsers.statusCode).toBe(200);
    expect(Array.isArray(listUsers.body.users)).toBe(true);

    const listComplaints = await request(app)
      .get("/api/admin/complaints")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(listComplaints.statusCode).toBe(200);
    expect(listComplaints.body.complaints.length).toBeGreaterThan(0);

    const delJob = await request(app)
      .delete(`/api/admin/jobs/${jobId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(delJob.statusCode).toBe(200);
    expect(delJob.body.deleted).toBe(true);

    const suspend = await request(app)
      .patch(`/api/admin/users/${pendingId}/suspend`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ is_suspended: true });
    expect(suspend.statusCode).toBe(200);
    expect(suspend.body.user.is_suspended).toBe(true);

    const blockedLogin = await request(app)
      .post("/api/auth/login")
      .send({ channel: "sms", phone: PENDING_PHONE, password: PASS });
    expect(blockedLogin.statusCode).toBe(403);
  });
});
