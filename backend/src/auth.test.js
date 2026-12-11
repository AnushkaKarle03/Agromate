import request from "supertest";
import app from "./app.js";
import pool from "./db/pool.js";

const TEST_PHONE = "9876501234";
const TEST_EMAIL = "testowner@agromate.in";
const STRONG_PASS = "Agro@2026";

async function cleanup() {
  await pool.query("DELETE FROM otp_codes WHERE target IN ($1, $2)", [TEST_PHONE, TEST_EMAIL]);
  await pool.query("DELETE FROM users WHERE phone = $1 OR email = $2", [TEST_PHONE, TEST_EMAIL]);
}

beforeAll(cleanup);
afterAll(async () => {
  await cleanup();
  await pool.end();
});

describe("Phone/Email OTP Verification & Registration Validation", () => {
  const smsBase = {
    name: "Test Farmer",
    channel: "sms",
    phone: TEST_PHONE,
    password: STRONG_PASS,
    role: "farmer",
    otp: "123456",
  };

  // 0. Name validation
  it.each([
    ["contains numbers", "Ramesh123"],
    ["contains special characters", "Ramesh@Patil"],
    ["too short", "R"],
  ])("rejects invalid name (%s)", async (_label, badName) => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ ...smsBase, name: badName });
    expect(res.statusCode).toBe(400);
    expect(res.body.error).toMatch(/letters/i);
  });

  // 1. Phone validation
  it("rejects phone number longer than 10 digits", async () => {
    const res = await request(app)
      .post("/api/auth/request-otp")
      .send({ channel: "sms", phone: "98765432101", purpose: "register" });
    expect(res.statusCode).toBe(400);
    expect(res.body.error).toMatch(/10 digits/i);
  });

  it("rejects phone number shorter than 10 digits", async () => {
    const res = await request(app)
      .post("/api/auth/request-otp")
      .send({ channel: "sms", phone: "98765", purpose: "register" });
    expect(res.statusCode).toBe(400);
  });

  it("rejects non-numeric phone number", async () => {
    const res = await request(app)
      .post("/api/auth/request-otp")
      .send({ channel: "sms", phone: "98765abcde", purpose: "register" });
    expect(res.statusCode).toBe(400);
  });

  // 2. Email validation
  it.each(["plainaddress", "user@", "@domain.com", "user@domain"])(
    "rejects invalid email format: %s",
    async (badEmail) => {
      const res = await request(app)
        .post("/api/auth/request-otp")
        .send({ channel: "email", email: badEmail, purpose: "register" });
      expect(res.statusCode).toBe(400);
      expect(res.body.error).toMatch(/email/i);
    }
  );

  // 3. Password validation
  it.each([
    ["no uppercase", "agro@2026"],
    ["no lowercase", "AGRO@2026"],
    ["no number", "Agro@Test"],
    ["no special char", "Agro2026"],
    ["too short", "Ag@1a"],
  ])("rejects weak password (%s)", async (_label, badPass) => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ ...smsBase, password: badPass });
    expect(res.statusCode).toBe(400);
  });

  // 4. Cannot register without valid OTP
  it("blocks registration if OTP was not requested/verified (401)", async () => {
    const res = await request(app).post("/api/auth/register").send(smsBase);
    expect(res.statusCode).toBe(401);
  });

  // 5. Full Phone (SMS) OTP Register & Login flow
  let smsToken;
  it("registers via Phone + SMS OTP after verification (201)", async () => {
    const otpReq = await request(app)
      .post("/api/auth/request-otp")
      .send({ channel: "sms", phone: TEST_PHONE, purpose: "register" });
    expect(otpReq.statusCode).toBe(200);
    expect(otpReq.body.devOtp).toMatch(/^\d{6}$/);

    // Wrong OTP fails
    const badReg = await request(app)
      .post("/api/auth/register")
      .send({ ...smsBase, otp: "000000" });
    expect(badReg.statusCode).toBe(401);

    // Correct OTP succeeds
    const goodReg = await request(app)
      .post("/api/auth/register")
      .send({ ...smsBase, otp: otpReq.body.devOtp });
    expect(goodReg.statusCode).toBe(201);
    expect(goodReg.body.token).toBeTruthy();
    expect(goodReg.body.user.phone).toBe(TEST_PHONE);
    smsToken = goodReg.body.token;
  });

  it("logs in via Phone + SMS OTP (200)", async () => {
    const otpReq = await request(app)
      .post("/api/auth/request-otp")
      .send({ channel: "sms", phone: TEST_PHONE, purpose: "login" });
    expect(otpReq.statusCode).toBe(200);

    const verifyRes = await request(app)
      .post("/api/auth/verify-otp")
      .send({ channel: "sms", phone: TEST_PHONE, otp: otpReq.body.devOtp });
    expect(verifyRes.statusCode).toBe(200);
    expect(verifyRes.body.token).toBeTruthy();
  });

  // 6. Full Email OTP Register & Login flow
  it("registers and logs in via Email + Email OTP (201 / 200)", async () => {
    const otpReq = await request(app)
      .post("/api/auth/request-otp")
      .send({ channel: "email", email: TEST_EMAIL, purpose: "register" });
    expect(otpReq.statusCode).toBe(200);
    expect(otpReq.body.channel).toBe("email");

    const regRes = await request(app).post("/api/auth/register").send({
      name: "Test Owner",
      channel: "email",
      email: TEST_EMAIL,
      password: STRONG_PASS,
      role: "owner",
      otp: otpReq.body.devOtp,
    });
    expect(regRes.statusCode).toBe(201);
    expect(regRes.body.user.email).toBe(TEST_EMAIL);
    expect(regRes.body.user.phone).toBeNull();

    // Login via Email OTP
    const loginOtp = await request(app)
      .post("/api/auth/request-otp")
      .send({ channel: "email", email: TEST_EMAIL, purpose: "login" });
    expect(loginOtp.statusCode).toBe(200);

    const verifyRes = await request(app)
      .post("/api/auth/verify-otp")
      .send({ channel: "email", email: TEST_EMAIL, otp: loginOtp.body.devOtp });
    expect(verifyRes.statusCode).toBe(200);
    expect(verifyRes.body.token).toBeTruthy();
  });

  it("allows OTP-verified registered user to post a job immediately (201)", async () => {
    const res = await request(app)
      .post("/api/jobs")
      .set("Authorization", `Bearer ${smsToken}`)
      .send({
        title: "Wheat Harvest",
        required_skill: "Harvesting",
        wage_offered: 500,
        work_date: "2026-12-10",
      });
    expect(res.statusCode).toBe(201);
  });
});
