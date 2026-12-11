# AgroMate Security Audit

## Implemented controls

- Hosting environment values now take precedence over backend `.env`; production startup requires a PostgreSQL URL, a 32+ character JWT secret, and valid configured frontend origin(s).
- CORS allows only exact configured HTTP(S) origins; Helmet headers, JSON request size limit, production-safe error responses, and a health check with database readiness are enabled.
- Authentication and OTP endpoints have IP-based throttling; OTPs use cryptographic randomness, database hashes, five locked verification attempts, five-minute expiry, transactional consumption, and a 60-second resend cooldown. Provider delivery failures roll back OTP persistence; production returns a service-unavailable response when the provider is not configured.
- JWTs expire after seven days; passwords use bcrypt; authenticated user state is reloaded from PostgreSQL; role and ownership checks are retained and booking status transitions are narrowed.
- Public profiles no longer expose phone numbers. Complaint creation verifies booking participation. Payment reports remain pending until the booking provider confirms receipt; only in-person methods are accepted, and no gateway is integrated.
- Local PostgreSQL connection strings with passwords were removed from tracked project documentation. Rotate any credentials that were active or published; ignored local `.env` values were not exposed in reports.
- Demo seeding is opt-in, disallowed in production, requires a per-environment strong password, does not create an administrator, and no longer overwrites existing user credentials. First-admin provisioning is a separate one-time script.
- SQL values use parameter binding in reviewed routes; request details and credentials are not included in production error logs.

## Residual risks and required actions

| Issue | Status | Action |
|---|---|---|
| In-person payment confirmation | **FIXED** | Farmer reports are stored as pending; only the booking provider can confirm receipt and mark them paid. Keep offline/cash reconciliation procedures outside the application. |
| Local PostgreSQL credential in documentation | **FIXED IN WORKTREE** | Both tracked documentation examples now use placeholders. Rotate the credential if active or published; deleting it from the current files does not remove it from Git history. |
| Email/SMS delivery | **BLOCKED BY EXTERNAL CREDENTIALS** | Configure Gmail App Password and/or Twilio values in Render; exercise delivery with verified addresses/numbers. |
| Rate-limit coordination | **PARTIALLY FIXED** | Current limiter is in-memory per process and resets on restart; configure a shared rate-limit store before scaling to multiple instances. OTP attempt limits and database resend locks remain server-side. |
| Frontend token storage | **PARTIALLY FIXED** | JWT remains in `localStorage`; use short-lived access tokens with secure, HttpOnly, SameSite cookies or another reviewed token-storage design before higher-risk deployment. |
| Backend test dependency advisories | **PARTIALLY FIXED** | Production dependencies have no reported high-severity issues. `npm audit` reports 18 moderate advisories in Jest's transitive `glob`/`minimatch` development chain; npm's suggested forced downgrade was not applied because backend tests could not run against PostgreSQL. |
| Frontend automated security tests | **NOT FIXED** | No React component test runner/testing-library is configured; add a maintained UI test suite before treating user-facing auth/security behavior as fully covered. |
| Validation coverage | **PARTIALLY FIXED** | Critical auth, booking, complaint, and admin fields have checks, but request DTO/schema validation is not centralized across every endpoint. |
| Production penetration test | **NOT FIXED** | This source audit and local tests are not a hosted penetration test or external security certification. |

No hosted deployment or Gmail/Twilio credential verification was performed. Do not treat this report as evidence of a completed penetration test.

The local database credential discovered in two tracked documentation files has been replaced with a placeholder in the current worktree. If it was active or published, rotate it; the Git history was not rewritten. An ignored local `backend/.env` exists and must remain untracked.
