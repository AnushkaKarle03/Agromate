# AgroMate Project Audit

**Audit scope:** Existing React/Vite frontend, Express API, PostgreSQL access and migrations, OTP/email/SMS, seed data, tests, and deployment configuration.

## Summary

The project has working marketplace features and parameterized SQL for most data access, but it is not production-ready. The most serious issues are unauthenticated OTP abuse and development OTP logging in production, unsafe deployment defaults, untracked migrations with an incomplete fresh schema, weak booking transition/availability enforcement, and a hardcoded fake Razorpay success path. The frontend is a custom tab-based SPA rather than a React Router application and does not have a frontend test runner.

## Findings

| Area | Finding | Severity |
|---|---|---|
| Configuration | `dotenv` is loaded with `override: true` in the app, pool, and migration runner; the local file can override hosting values. Production startup accepts missing database/JWT/CORS configuration, and JWT has a known fallback secret. | Critical |
| Database | The migration runner executes every SQL file every run and has no history or concurrency lock. Migration `010` constrains `jobs.people_needed` before any existing migration creates it; API code also queries/inserts `target_type`, which is not added by the existing migrations. | Critical |
| OTP | OTPs use `Math.random`; provider-unconfigured paths log the OTP, including in production; no resend cooldown exists; OTP persistence occurs before delivery; failed delivery can still return a success-shaped response. | Critical |
| API security | CORS is unrestricted; no endpoint rate limiting or body-size limit is configured; production error handling returns exception messages; database errors during authentication are misreported as invalid tokens. | High |
| Authorization/business logic | Booking status transitions are not restricted by actor/state, the farmer can mark completion, and concurrent acceptance can double-book. Booking creation does not validate provider/resource ownership or amounts. | High |
| Payments | `razorpay` creates synthetic test order/payment IDs and records payment as `paid` without a gateway. | Critical |
| Frontend | API base URL is configurable, but expired-token handling does not notify auth state; marketplace list failures are silently shown as empty results; no frontend unit/component tests exist. Demo login buttons and credentials are shipped in UI code. | High |
| Seed/administration | Seed upserts fixed demo users (including a default admin) and prints shared demo credentials. It has no production guard and can modify pre-existing accounts. No secure first-admin provisioning workflow is documented. | Critical |
| Deployment/docs | Vite has an SPA-compatible entry point but no explicit Vercel rewrite file. There is no Render start/health/migration guidance; README is the AGENT_MD framework README, not project documentation. | High |
| Testing | Existing backend Jest tests are integration tests requiring a real PostgreSQL database and delete fixture users/OTP rows. They do not safely provision an isolated test database. Frontend has only static check scripts, not UI/security tests. | High |
| Scale/reliability | Several collection endpoints return unbounded results; some multi-step actions commit records before notifications are written; API error/loading presentation is inconsistent. | Medium |

## Positive observations

- Most SQL values are passed as PostgreSQL parameters; the dynamic column in contact lookup is selected from a fixed allowlist.
- Authenticated user identity is reloaded from PostgreSQL, and most profile/listing updates include ownership predicates.
- Passwords use bcryptjs, JWTs have a seven-day expiry, and role checks exist for admin, farmer, labourer, and machinery-owner routes.
- The frontend uses `VITE_API_URL` in its shared API client and does not require server credentials in the Vite bundle.
- The repository `.gitignore` excludes a root `.env`; the local `backend/.env` is not tracked.

## Audit limits

No hosted Render/Vercel project or external Gmail/Twilio credentials were available for deployment/provider verification. PostgreSQL integration tests require a dedicated database configured through `TEST_DATABASE_URL`; in this continuation that variable was absent and configured local PostgreSQL credentials were rejected.

## Remediation status

The findings above describe the initial state. After remediation:

| Area | Status | Notes |
|---|---|---|
| Configuration and secrets | **FIXED** | Hosting environment values take precedence; production validates required settings; no frontend source contains a hardcoded localhost API URL or matching embedded API/JWT/auth token assignment. |
| Database migrations | **PARTIALLY FIXED** | Applied migrations are tracked transactionally under an advisory lock, with legacy-schema adoption and idempotent migrations. Migration paths could not be revalidated in this continuation because PostgreSQL authentication failed. |
| OTP and provider handling | **PARTIALLY FIXED** | Secure OTP storage, expiry, attempt limits, cooldown, and failure handling are implemented. Actual Gmail/Twilio delivery is blocked until external credentials are configured and tested. |
| API security and authorization | **PARTIALLY FIXED** | CORS, Helmet, rate limiting, body limits, JWT checks, role checks, and ownership checks are implemented. The limiter is process-local, and request validation is not yet centralized across every endpoint. |
| Booking, complaints, and payment behavior | **PARTIALLY FIXED** | Booking state/availability and ownership checks were tightened. In-person payment reports require provider confirmation before becoming paid; no gateway is integrated. Integration tests could not be rerun in this continuation. |
| Frontend and API connectivity | **PARTIALLY FIXED** | Shared API configuration, auth/error handling, and key loading/error UX were improved. There is no automated frontend component test suite, and JWT storage remains in `localStorage`. |
| Seed and first administrator | **FIXED** | Production seeding is blocked; demo seed is explicitly gated; administrator creation is a separate one-time command. |
| Deployment and documentation | **PARTIALLY FIXED** | Render/Vercel configuration and operational docs exist, but no hosted deployment or production database was available to verify. |
| Performance and full endpoint coverage | **PARTIALLY FIXED** | Core paths were reviewed; some collection endpoints remain unpaginated and a full endpoint-by-endpoint production test has not been performed. |

See `TEST_REPORT.md`, `SECURITY_AUDIT_REPORT.md`, and `FINAL_PROJECT_STATUS.md` for validation results and remaining work.
