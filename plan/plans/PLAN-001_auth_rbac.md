# PLAN-001: Auth, OTP/Password Login, RBAC & Admin Verification

**Created:** 2026-12-01
**Status:** Draft
**Addresses:** Provide secure registration and login with JWT role-based access control (RBAC), profile and ID document uploads, and an Admin verification gate.

---

## 1. Context & motivation

PLAN-000 delivers a running backend with an empty schema. Users cannot register, log in, or be distinguished by role. This plan adds authentication (phone OTP + password), JWT sessions with role claims (`farmer`, `labourer`, `owner`, `admin`), Cloudinary-backed document uploads, and an Admin verification queue that blocks unverified users from posting or booking.

---

## 2. Goals

- **G1:** `POST /api/auth/register` creates a user, hashes the password with `bcrypt`, and returns a JWT containing `userId` and `role`.
- **G2:** `POST /api/auth/request-otp` sends a 6-digit OTP (console-logged in dev); `POST /api/auth/verify-otp` validates it and issues a JWT.
- **G3:** `authenticate` middleware rejects requests without a valid JWT (`401`).
- **G4:** `requireRole('farmer')` middleware rejects users with a different role (`403`).
- **G5:** `requireVerified` middleware blocks unverified users from posting jobs, listing machinery, applying, or booking (`403`).
- **G6:** Admin can list pending verifications and approve/reject them via `GET /api/admin/verifications` and `PATCH /api/admin/verifications/:userId`.
- **G7:** Frontend Login/Register screen, Profile & ID upload screen, and Admin Verification Queue page are functional.
- **G8:** All auth-related Jest + Supertest tests pass with ≥80% branch coverage on auth modules.

---

## 3. Non-goals

- SMS delivery via Twilio/MSG91 — OTP is console-logged in dev; SMS integration is PLAN-004.
- Job posting CRUD — that is PLAN-002.
- Payment flow — that is PLAN-003.

---

## 4. Approach

### 4.1 Registration & login

We add `backend/src/routes/auth.js` with endpoints for register, request-otp, verify-otp, login (phone + password), and me. Passwords are hashed with `bcrypt` (12 rounds). OTP codes are stored in a `otp_codes` table with a 5-minute expiry and a 5-attempt limit.

### 4.2 JWT issuance

We use `jsonwebtoken` to sign tokens with a secret from `process.env.JWT_SECRET`. Tokens contain `{ userId, role }` and expire in 7 days.

### 4.3 Middleware stack

Three middleware functions in `backend/src/middleware/`:
- `authenticate.js` — verifies JWT, attaches `req.user`.
- `requireRole.js` — factory function: `requireRole('admin')` checks `req.user.role`.
- `requireVerified.js` — checks `req.user.is_verified` from the DB (or from the JWT claim if we include it).

### 4.4 Admin verification

Admin-only endpoints in `backend/src/routes/admin.js`. The `users` table has an `is_verified` boolean column (default `false`). Admin sets it to `true` or adds a `rejection_reason`.

### 4.5 Cloudinary uploads

We add `backend/src/services/cloudinary.js` using the `cloudinary` npm package. Profile photos and ID documents are uploaded via `POST /api/upload` (authenticated), and the returned URL is stored on the user's row.

### 4.6 Frontend

- `frontend/src/pages/LoginPage.jsx` — OTP and Password tabs.
- `frontend/src/pages/ProfilePage.jsx` — profile form with Cloudinary upload.
- `frontend/src/pages/admin/VerificationQueuePage.jsx` — table of pending users with approve/reject buttons.

---

## 5. Task breakdown

| # | Task | Est. | Depends on |
|---|------|------|------------|
| 1 | Write Jest tests for register, login, OTP flow, invalid inputs | 1 hr | PLAN-000 |
| 2 | Implement `routes/auth.js` (register, login, request-otp, verify-otp, me) | 2 hr | 1 |
| 3 | Write Jest tests for `authenticate`, `requireRole`, `requireVerified` middleware | 45 min | — |
| 4 | Implement middleware (`authenticate.js`, `requireRole.js`, `requireVerified.js`) | 1 hr | 3 |
| 5 | Write Jest tests for admin verification endpoints | 30 min | — |
| 6 | Implement `routes/admin.js` (list verifications, approve/reject) | 1 hr | 5 |
| 7 | Implement `services/cloudinary.js` and `POST /api/upload` | 45 min | 2 |
| 8 | Build frontend LoginPage, ProfilePage, VerificationQueuePage | 2 hr | 2, 4 |
| 9 | Run full test suite, fix failures, update `current_state_report.md` | 30 min | 1–8 |

---

## 6. Risks & mitigations

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| Cloudinary credentials missing in dev | Medium | Low | Fall back to local file storage in dev; document Cloudinary setup in `README.md` |
| OTP brute-force in production | Medium | High | Enforce 5-attempt limit and 5-minute expiry at the DB level |
| JWT secret leaked | Low | High | Load from `process.env.JWT_SECRET`; never commit to repo |

---

## 7. Success criteria

- [ ] User can register, upload ID, and log in via OTP or password
- [ ] Unverified user receives `403` on protected endpoints
- [ ] Admin approves verification; user can then access protected endpoints
- [ ] All auth Jest + Supertest tests pass
- [ ] `current_state_report.md` updated

---

## 8. References

- `AGENT_MD_v1/spec.md` — Feature 1 (Auth, OTP/Password Login, RBAC)
- `AGENT_MD_v1/plan/plans/PLAN-000_repo_bootstrap.md` — prerequisite
