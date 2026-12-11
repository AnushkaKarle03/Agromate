import request from "supertest";
import bcrypt from "bcryptjs";
import app from "./app.js";
import pool from "./db/pool.js";

const FARMER_PHONE = "9990000001";
const LABOURER_PHONE = "9990000002";
const PENDING_PHONE = "9990000003";
const BACKUP_PHONE = "9990000004";
const THIRD_LABOURER_PHONE = "9990000005";
const OWNER_PHONE = "9990000006";
const ADMIN_PHONE = "9990000000";
const UNVERIFIED_ADMIN_PHONE = "9990000009";
const PASS = "Agro@2026";

let farmerToken;
let labourerToken;
let backupToken;
let thirdLabourerToken;
let ownerToken;
let pendingToken;
let adminToken;
let unverifiedAdminToken;
let farmerId;
let labourerId;
let backupId;
let thirdLabourerId;
let ownerId;
let pendingId;
let jobId;
let bookingId;

async function cleanup() {
  await pool.query("DELETE FROM otp_codes WHERE target IN ($1,$2,$3,$4,$5,$6,$7,$8)", [
    FARMER_PHONE,
    LABOURER_PHONE,
    PENDING_PHONE,
    BACKUP_PHONE,
    THIRD_LABOURER_PHONE,
    OWNER_PHONE,
    ADMIN_PHONE,
    UNVERIFIED_ADMIN_PHONE,
  ]);
  await pool.query("DELETE FROM users WHERE phone IN ($1,$2,$3,$4,$5,$6,$7,$8)", [
    FARMER_PHONE,
    LABOURER_PHONE,
    PENDING_PHONE,
    BACKUP_PHONE,
    THIRD_LABOURER_PHONE,
    OWNER_PHONE,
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

  const backupRes = await pool.query(
    "INSERT INTO users (name, phone, password_hash, role, is_verified) VALUES ('Backup Labourer', $1, $2, 'labourer', TRUE) RETURNING id",
    [BACKUP_PHONE, hash]
  );
  backupId = backupRes.rows[0].id;
  await pool.query(
    "INSERT INTO labourer_profiles (user_id, skills, daily_wage) VALUES ($1, $2, 450)",
    [backupId, ["Harvesting"]]
  );

  const thirdLabourerRes = await pool.query(
    "INSERT INTO users (name, phone, password_hash, role, is_verified) VALUES ('Third Labourer', $1, $2, 'labourer', TRUE) RETURNING id",
    [THIRD_LABOURER_PHONE, hash]
  );
  thirdLabourerId = thirdLabourerRes.rows[0].id;
  await pool.query(
    "INSERT INTO labourer_profiles (user_id, skills, daily_wage) VALUES ($1, $2, 450)",
    [thirdLabourerId, ["Harvesting"]]
  );

  const ownerRes = await pool.query(
    "INSERT INTO users (name, phone, password_hash, role, is_verified) VALUES ('Test Machine Owner', $1, $2, 'owner', TRUE) RETURNING id",
    [OWNER_PHONE, hash]
  );
  ownerId = ownerRes.rows[0].id;
  await pool.query(
    "INSERT INTO machinery (owner_id, title, category, price_per_day) VALUES ($1, 'Test Tractor', 'Tractor', 1000)",
    [ownerId]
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
  backupToken = await login(BACKUP_PHONE);
  thirdLabourerToken = await login(THIRD_LABOURER_PHONE);
  ownerToken = await login(OWNER_PHONE);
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

  it("blocks role-specific APIs for users without that role", async () => {
    const res = await request(app)
      .get("/api/labourers/me")
      .set("Authorization", `Bearer ${farmerToken}`);
    expect(res.statusCode).toBe(403);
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

    const farmerCompletes = await request(app)
      .patch(`/api/bookings/${bookingId}/status`)
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({ status: "completed" });
    expect(farmerCompletes.statusCode).toBe(409);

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
      .set("Authorization", `Bearer ${labourerToken}`)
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

  it("10 & 11. Requires provider confirmation before marking an in-person payment paid", async () => {
    const gatewayPayment = await request(app)
      .post("/api/payments")
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({ booking_id: bookingId, method: "razorpay", amount: 450 });
    expect(gatewayPayment.statusCode).toBe(400);

    const payRes = await request(app)
      .post("/api/payments")
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({ booking_id: bookingId, method: "cash", amount: 450 });
    expect(payRes.statusCode).toBe(201);
    expect(payRes.body.payment.status).toBe("pending");

    const farmerConfirm = await request(app)
      .patch(`/api/payments/${payRes.body.payment.id}/confirm`)
      .set("Authorization", `Bearer ${farmerToken}`);
    expect(farmerConfirm.statusCode).toBe(403);

    const providerConfirm = await request(app)
      .patch(`/api/payments/${payRes.body.payment.id}/confirm`)
      .set("Authorization", `Bearer ${labourerToken}`);
    expect(providerConfirm.statusCode).toBe(200);
    expect(providerConfirm.body.payment.status).toBe("paid");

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

  it("15. Updates profile with DOB (calculates age), gender, farm_address, experience and keeps email/phone private on public profile", async () => {
    const patchFarmer = await request(app)
      .patch("/api/auth/profile")
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({
        name: "Ramesh Updated",
        email: "privatefarmer@agromate.in",
        dob: "1996-01-01",
        gender: "Male",
        address: "Sinnar, Nashik",
        farm_address: "Plot 42, Sinnar",
        latitude: 20,
        longitude: 73.8,
        preferred_language: "mr",
      });
    expect(patchFarmer.statusCode).toBe(200);
    expect(patchFarmer.body.user.email).toBe("privatefarmer@agromate.in");
    expect(patchFarmer.body.user.age).toBeGreaterThanOrEqual(29);
    expect(patchFarmer.body.user.farm_address).toBe("Plot 42, Sinnar");
    expect(patchFarmer.body.user.latitude).toBe(20);
    expect(patchFarmer.body.user.longitude).toBe(73.8);
    const partialCoordinates = await request(app)
      .patch("/api/auth/profile")
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({ latitude: 21 });
    expect(partialCoordinates.statusCode).toBe(400);

    const patchLab = await request(app)
      .put("/api/labourers/me")
      .set("Authorization", `Bearer ${labourerToken}`)
      .send({ skills: ["Harvesting", "Irrigation"], experience_years: 6, daily_wage: 500 });
    expect(patchLab.statusCode).toBe(200);
    expect(patchLab.body.profile.experience_years).toBe(6);

    const pubFarmer = await request(app).get(`/api/auth/users/${farmerId}/public`);
    expect(pubFarmer.statusCode).toBe(200);
    expect(pubFarmer.body.profile.name).toBe("Ramesh Updated");
    expect(pubFarmer.body.profile.gender).toBe("Male");
    expect(pubFarmer.body.profile.age).toBeGreaterThanOrEqual(29);
    expect(pubFarmer.body.profile.farm_address).toBe("Plot 42, Sinnar");
    // Email must remain private and NOT be exposed publicly
    expect(pubFarmer.body.profile.email).toBeUndefined();
    expect(pubFarmer.body.profile.phone).toBeUndefined();
    expect(pubFarmer.body.profile.preferred_language).toBe("mr");
  });

  it("16. Supports multiple roles (farmer + labourer) and role switching", async () => {
    const multiRes = await request(app)
      .patch("/api/auth/profile")
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({
        roles: ["farmer", "labourer"],
        role: "labourer",
        farm_address: "Plot 99, Nashik",
      });
    expect(multiRes.statusCode).toBe(200);
    expect(multiRes.body.user.roles).toEqual(["farmer", "labourer"]);
    expect(multiRes.body.user.role).toBe("labourer");

    // Can now save labourer skills & experience while keeping farmer farm_address
    const labSave = await request(app)
      .put("/api/labourers/me")
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({ skills: ["Ploughing"], experience_years: 4, daily_wage: 480 });
    expect(labSave.statusCode).toBe(200);

    // Can still post a job as farmer because 'farmer' is in roles
    const jobPost = await request(app)
      .post("/api/jobs")
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({
        title: "Multi-role Farmer Job",
        required_skill: "Sowing",
        wage_offered: 500,
        work_date: "2026-12-28",
      });
    expect(jobPost.statusCode).toBe(201);

    const pubMulti = await request(app).get(`/api/auth/users/${farmerId}/public`);
    expect(pubMulti.statusCode).toBe(200);
    expect(pubMulti.body.profile.roles).toEqual(["farmer", "labourer"]);
    expect(pubMulti.body.profile.labourer_profile.skills).toEqual(["Ploughing"]);
  });

  it("17. Rejects age under 14 and empty phone, and accepts Unicode (Marathi/Hindi) full name", async () => {
    const underage = await request(app)
      .patch("/api/auth/profile")
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({ dob: "2018-05-01" });
    expect(underage.statusCode).toBe(400);
    expect(underage.body.error).toMatch(/14/i);

    const emptyPhone = await request(app)
      .patch("/api/auth/profile")
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({ phone: "" });
    expect(emptyPhone.statusCode).toBe(400);

    const unicodeName = await request(app)
      .patch("/api/auth/profile")
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({ name: "रमेश पाटील" });
    expect(unicodeName.statusCode).toBe(200);
    expect(unicodeName.body.user.name).toBe("रमेश पाटील");
  });

  it("18. Posts role-filtered jobs, requests up to needed plus one, and finalizes the selected team", async () => {
    const invalidJob = await request(app)
      .post("/api/jobs")
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({
        title: "Invalid Hiring Job",
        required_skill: "Harvesting",
        people_needed: 0,
        wage_offered: 500,
        work_date: "2026-12-28",
      });
    expect(invalidJob.statusCode).toBe(400);

    const labourJob = await request(app)
      .post("/api/jobs")
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({
        title: "Harvest Team",
        required_skill: "Harvesting",
        people_needed: 1,
        target_type: "labour",
        wage_offered: 500,
        work_date: "2026-12-28",
        work_start_time: "09:00",
        work_end_time: "15:00",
        latitude: 20,
        longitude: 73.8,
      });
    expect(labourJob.statusCode).toBe(201);
    const labourJobId = labourJob.body.job.id;
    expect(labourJob.body.job.people_needed).toBe(1);
    expect(labourJob.body.job.target_type).toBe("labour");

    const labourJobs = await request(app).get("/api/jobs?target_type=labour");
    expect(labourJobs.statusCode).toBe(200);
    expect(labourJobs.body.jobs.every((job) => job.target_type === "labour")).toBe(true);

    const application = await request(app)
      .post(`/api/jobs/${labourJobId}/apply`)
      .set("Authorization", `Bearer ${labourerToken}`)
      .send({ message: "Ready to harvest" });
    expect(application.statusCode).toBe(201);

    const candidateRes = await request(app)
      .get(`/api/jobs/${labourJobId}/candidates`)
      .set("Authorization", `Bearer ${farmerToken}`);
    expect(candidateRes.statusCode).toBe(200);
    expect(candidateRes.body.candidates).toHaveLength(3);
    expect(candidateRes.body.candidates.find((candidate) => candidate.worker_id === labourerId).has_applied).toBe(true);
    expect(candidateRes.body.candidates.find((candidate) => candidate.worker_id === labourerId).available_for_job_time).toBe(true);
    expect(candidateRes.body.candidates.find((candidate) => candidate.worker_id === labourerId).distance_km).toBeGreaterThan(0);
    expect(candidateRes.body.candidates.find((candidate) => candidate.worker_id === labourerId).within_budget).toBe(true);

    const sendRequests = await request(app)
      .post(`/api/jobs/${labourJobId}/requests`)
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({ worker_ids: [labourerId, backupId] });
    expect(sendRequests.statusCode).toBe(201);
    expect(sendRequests.body.requests).toHaveLength(2);
    const mismatchedWorkerRequest = await request(app)
      .post(`/api/jobs/${labourJobId}/request`)
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({ worker_id: ownerId });
    expect(mismatchedWorkerRequest.statusCode).toBe(400);

    const lowBudgetJob = await request(app)
      .post("/api/jobs")
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({
        title: "Budget Mismatch Job",
        required_skill: "Harvesting",
        wage_offered: 300,
        work_date: "2026-12-28",
      });
    expect(lowBudgetJob.statusCode).toBe(201);
    const overBudgetWorkerRequest = await request(app)
      .post(`/api/jobs/${lowBudgetJob.body.job.id}/request`)
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({ worker_id: labourerId });
    expect(overBudgetWorkerRequest.statusCode).toBe(400);

    const overLimit = await request(app)
      .post(`/api/jobs/${labourJobId}/requests`)
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({ worker_ids: [thirdLabourerId] });
    expect(overLimit.statusCode).toBe(400);

    const workerInbox = await request(app)
      .get("/api/jobs/requests/me")
      .set("Authorization", `Bearer ${backupToken}`);
    expect(workerInbox.statusCode).toBe(200);
    expect(workerInbox.body.requests.some((jobRequest) => jobRequest.job_id === labourJobId)).toBe(true);

    for (const [workerId, token] of [[labourerId, labourerToken], [backupId, backupToken]]) {
      const requestRow = sendRequests.body.requests.find((item) => item.worker_id === workerId);
      const accepted = await request(app)
        .patch(`/api/jobs/requests/${requestRow.id}`)
        .set("Authorization", `Bearer ${token}`)
        .send({ status: "accepted" });
      expect(accepted.statusCode).toBe(200);
      expect(accepted.body.request.status).toBe("accepted");
    }

    const farmerNotifications = await request(app)
      .get("/api/notifications")
      .set("Authorization", `Bearer ${farmerToken}`);
    expect(farmerNotifications.body.notifications.some(
      (notification) => notification.type === "job_response" && notification.message.includes("accepted your request")
    )).toBe(true);

    const declineJob = await request(app)
      .post("/api/jobs")
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({
        title: "Backup Harvest Job",
        required_skill: "Harvesting",
        wage_offered: 500,
        work_date: "2026-12-30",
      });
    const declineRequest = await request(app)
      .post(`/api/jobs/${declineJob.body.job.id}/request`)
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({ worker_id: thirdLabourerId });
    const declined = await request(app)
      .patch(`/api/jobs/requests/${declineRequest.body.request.id}`)
      .set("Authorization", `Bearer ${thirdLabourerToken}`)
      .send({ status: "declined" });
    expect(declined.statusCode).toBe(200);
    const farmerNotificationsAfterDecline = await request(app)
      .get("/api/notifications")
      .set("Authorization", `Bearer ${farmerToken}`);
    expect(farmerNotificationsAfterDecline.body.notifications.some(
      (notification) => notification.type === "job_response" && notification.message.includes("declined your request")
    )).toBe(true);

    const chooseTooMany = await request(app)
      .patch(`/api/jobs/${labourJobId}/choose`)
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({ worker_ids: [labourerId, backupId] });
    expect(chooseTooMany.statusCode).toBe(400);

    const chooseWorker = await request(app)
      .patch(`/api/jobs/${labourJobId}/choose`)
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({ worker_ids: [labourerId] });
    expect(chooseWorker.statusCode).toBe(200);
    expect(chooseWorker.body.selection.filled).toBe(true);

    const chosenNotice = await pool.query(
      "SELECT message FROM notifications WHERE user_id = $1 AND type = 'job_chosen' ORDER BY created_at DESC LIMIT 1",
      [labourerId]
    );
    expect(chosenNotice.rows[0].message).toContain("You have been chosen");

    const backupStatus = await pool.query(
      "SELECT status FROM job_requests WHERE job_id = $1 AND worker_id = $2",
      [labourJobId, backupId]
    );
    expect(backupStatus.rows[0].status).toBe("not_needed");
    const apology = await pool.query(
      "SELECT message FROM notifications WHERE user_id = $1 AND type = 'job_not_needed' ORDER BY created_at DESC LIMIT 1",
      [backupId]
    );
    expect(apology.rows[0].message).toMatch(/Sorry for the inconvenience, please don't come/i);

    const machineJob = await request(app)
      .post("/api/jobs")
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({
        title: "Tractor Work",
        required_skill: "Tractor",
        people_needed: 1,
        target_type: "machine",
        wage_offered: 1000,
        work_date: "2026-12-29",
        latitude: 20,
        longitude: 73.8,
      });
    expect(machineJob.statusCode).toBe(201);
    const machineJobId = machineJob.body.job.id;

    const nearbyJobs = await request(app).get("/api/jobs?lat=20&lng=73.8&radius_km=5");
    expect(nearbyJobs.statusCode).toBe(200);
    expect(nearbyJobs.body.jobs.some((job) => job.id === machineJobId)).toBe(true);
    expect(nearbyJobs.body.jobs.find((job) => job.id === machineJobId).latitude).toBeUndefined();

    const machineCandidates = await request(app)
      .get(`/api/jobs/${machineJobId}/candidates`)
      .set("Authorization", `Bearer ${farmerToken}`);
    expect(machineCandidates.statusCode).toBe(200);
    expect(machineCandidates.body.candidates.map((candidate) => candidate.worker_id)).toEqual([ownerId]);

    const wrongRoleApply = await request(app)
      .post(`/api/jobs/${machineJobId}/apply`)
      .set("Authorization", `Bearer ${labourerToken}`)
      .send({ message: "I can work" });
    expect(wrongRoleApply.statusCode).toBe(403);

    const ownerApply = await request(app)
      .post(`/api/jobs/${machineJobId}/apply`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ message: "Tractor available" });
    expect(ownerApply.statusCode).toBe(201);
    const ownerRequest = await request(app)
      .post(`/api/jobs/${machineJobId}/request`)
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({ worker_id: ownerId });
    expect(ownerRequest.statusCode).toBe(201);
  });

  it("19. Saves and exposes labourer availability, blocks unavailable bookings, and allows labourer-to-farmer reviews", async () => {
    const saveAvailability = await request(app)
      .put("/api/labourers/me")
      .set("Authorization", `Bearer ${labourerToken}`)
      .send({
        skills: ["Harvesting"],
        daily_wage: 550,
        availability_dates: ["2026-12-31", "2026-12-30", "2026-12-31"],
        available_from: "09:00",
        available_until: "15:00",
        latitude: 19.9975,
        longitude: 73.7898,
      });
    expect(saveAvailability.statusCode).toBe(200);
    expect(saveAvailability.body.profile.availability_dates).toEqual(["2026-12-30", "2026-12-31"]);
    expect(saveAvailability.body.profile.available_from).toMatch(/^09:00/);
    expect(saveAvailability.body.profile.available_until).toMatch(/^15:00/);

    const invalidDate = await request(app)
      .put("/api/labourers/me")
      .set("Authorization", `Bearer ${labourerToken}`)
      .send({ availability_dates: ["2026-02-30"] });
    expect(invalidDate.statusCode).toBe(400);

    const invalidTime = await request(app)
      .put("/api/labourers/me")
      .set("Authorization", `Bearer ${labourerToken}`)
      .send({ available_from: "17:00", available_until: "09:00" });
    expect(invalidTime.statusCode).toBe(400);

    const availableFilter = await request(app).get("/api/labourers?available_date=2026-12-31");
    expect(availableFilter.statusCode).toBe(200);
    expect(availableFilter.body.labourers.some((labourer) => labourer.user_id === labourerId)).toBe(true);

    const nearbyLabourers = await request(app).get("/api/labourers?lat=20&lng=73.8&radius_km=5");
    expect(nearbyLabourers.statusCode).toBe(200);
    expect(nearbyLabourers.body.labourers.some((labourer) => labourer.user_id === labourerId)).toBe(true);
    expect(nearbyLabourers.body.labourers.find((labourer) => labourer.user_id === labourerId).latitude).toBeUndefined();
    const distantLabourers = await request(app).get("/api/labourers?lat=30&lng=80&radius_km=5");
    expect(distantLabourers.body.labourers.some((labourer) => labourer.user_id === labourerId)).toBe(false);
    const invalidGeo = await request(app).get("/api/labourers?lat=91&lng=0&radius_km=5");
    expect(invalidGeo.statusCode).toBe(400);

    const machineListing = await request(app)
      .post("/api/machinery")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        title: "Nearby Test Harvester",
        category: "Harvester",
        price_per_day: 1500,
        availability_dates: ["2026-12-31"],
        available_from: "10:00",
        available_until: "16:00",
        latitude: 20.001,
        longitude: 73.802,
      });
    expect(machineListing.statusCode).toBe(201);
    const unlocatedMachine = await request(app)
      .post("/api/machinery")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        title: "Unlocated Test Seeder",
        category: "Seeder",
        price_per_day: 900,
        village: "Sinnar",
        district: "Nashik",
      });
    expect(unlocatedMachine.statusCode).toBe(201);
    const nearbyMachines = await request(app).get("/api/machinery?lat=20&lng=73.8&radius_km=5&available_date=2026-12-31");
    expect(nearbyMachines.statusCode).toBe(200);
    expect(nearbyMachines.body.machinery.some((machine) => machine.id === machineListing.body.machine.id)).toBe(true);
    expect(nearbyMachines.body.machinery.some((machine) => machine.id === unlocatedMachine.body.machine.id)).toBe(true);
    expect(nearbyMachines.body.machinery.find((machine) => machine.id === machineListing.body.machine.id).latitude).toBeUndefined();
    const unavailableMachines = await request(app).get("/api/machinery?available_date=2026-12-30");
    expect(unavailableMachines.body.machinery.some((machine) => machine.id === machineListing.body.machine.id)).toBe(false);

    const unavailableJob = await request(app)
      .post("/api/jobs")
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({
        title: "Worker Schedule Check",
        required_skill: "Harvesting",
        wage_offered: 550,
        work_date: "2026-12-29",
        work_start_time: "10:00",
        work_end_time: "12:00",
      });
    expect(unavailableJob.statusCode).toBe(201);
    const unavailableRequest = await request(app)
      .post(`/api/jobs/${unavailableJob.body.job.id}/request`)
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({ worker_id: labourerId });
    expect(unavailableRequest.statusCode).toBe(409);

    const unavailableBooking = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({
        provider_id: labourerId,
        booking_type: "labourer",
        booking_date: "2026-12-29",
        amount: 550,
      });
    expect(unavailableBooking.statusCode).toBe(409);

    const availableBooking = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${farmerToken}`)
      .send({
        provider_id: labourerId,
        booking_type: "labourer",
        booking_date: "2026-12-31",
        amount: 550,
      });
    expect(availableBooking.statusCode).toBe(201);
    const reviewBookingId = availableBooking.body.booking.id;

    const accept = await request(app)
      .patch(`/api/bookings/${reviewBookingId}/status`)
      .set("Authorization", `Bearer ${labourerToken}`)
      .send({ status: "accepted" });
    expect(accept.statusCode).toBe(200);

    const complete = await request(app)
      .patch(`/api/bookings/${reviewBookingId}/status`)
      .set("Authorization", `Bearer ${labourerToken}`)
      .send({ status: "completed" });
    expect(complete.statusCode).toBe(200);

    const labourerReview = await request(app)
      .post(`/api/bookings/${reviewBookingId}/rating`)
      .set("Authorization", `Bearer ${labourerToken}`)
      .send({ score: 4, comment: "Reliable farmer" });
    expect(labourerReview.statusCode).toBe(201);
    expect(labourerReview.body.rating.target_user_id).toBe(farmerId);

    const publicProfile = await request(app).get(`/api/auth/users/${labourerId}/public`);
    expect(publicProfile.statusCode).toBe(200);
    expect(publicProfile.body.profile.labourer_profile.availability_dates).toEqual(["2026-12-30", "2026-12-31"]);
  });
});
