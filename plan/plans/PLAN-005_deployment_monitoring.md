# PLAN-005: Deployment, Monitoring, Seed Data & Demo Polish

**Created:** 2026-12-01
**Status:** Draft
**Addresses:** Deploy the full stack to public URLs, add observability, seed demo data, run end-to-end acceptance tests, and prepare for the 2026-12-12 demo deadline.

---

## 1. Context & motivation

PLAN-004 delivers a fully translated, offline-capable PWA. The application runs only on localhost. This plan deploys it to Vercel (frontend) and Render (backend + managed PostgreSQL), adds Sentry error tracking and basic metrics, seeds a realistic demo dataset, and runs a final acceptance sweep against all v1.0 success criteria.

---

## 2. Goals

- **G1:** Frontend deployed to Vercel with HTTPS at a public URL.
- **G2:** Backend deployed to Render with a managed PostgreSQL instance; `GET /api/health` returns `{"status":"ok"}` at the public URL.
- **G3:** Sentry integrated in both frontend and backend for error tracking.
- **G4:** `backend/src/db/seed.js` creates demo accounts (Farmer, Labourer, Machinery Owner, Admin) with realistic geo-coordinates, sample jobs, machines, bookings, ratings, and complaints.
- **G5:** `README.md` documents demo credentials and step-by-step deploy instructions.
- **G6:** End-to-end test suite (Playwright or manual walkthrough) verifies every v1.0 success criterion.
- **G7:** Security review: OWASP top-10 checks, HTTPS enforcement, secret scanning.
- **G8:** All v1.0 success criteria from `spec.md` are verified before 2026-12-12.

---

## 3. Non-goals

- Custom domain or DNS setup — public Vercel/Render URLs are sufficient for the demo.
- Prometheus/Grafana dashboards — deferred to post-launch.
- Load testing or performance tuning — deferred.

---

## 4. Approach

### 4.1 Frontend deployment (Vercel)

We connect the GitHub repo to Vercel. Build command: `cd frontend && npm run build`. Output directory: `frontend/dist`. Environment variable: `VITE_API_URL` pointing to the Render backend URL.

### 4.2 Backend deployment (Render)

We create a Web Service on Render pointing to the `backend/` directory. Build command: `npm install`. Start command: `node src/app.js`. Environment variables: `DATABASE_URL` (Render-managed PostgreSQL), `JWT_SECRET`, `CLOUDINARY_URL`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`.

### 4.3 Sentry integration

We add `@sentry/node` to the backend and `@sentry/react` to the frontend. DSN is loaded from `process.env.SENTRY_DSN`. Source maps are uploaded during the build step.

### 4.4 Seed data

`backend/src/db/seed.js` is an idempotent script that inserts demo data. It is run via `npm run seed`. Demo credentials are printed to the console and documented in `README.md`.

### 4.5 Acceptance testing

We write a Playwright test suite (or document a manual walkthrough) that covers: login with each role, post a job, search, apply, book, pay (sandbox), rate, file a complaint, admin verify, admin resolve. Each step maps to a v1.0 success criterion from `spec.md`.

### 4.6 Security review

We run `npm audit` on both frontend and backend. We verify HTTPS is enforced on all public URLs. We scan the repo for leaked secrets using `gitleaks` or a similar tool.

---

## 5. Task breakdown

| # | Task | Est. | Depends on |
|---|------|------|------------|
| 1 | Connect GitHub repo to Vercel; configure build and env vars | 30 min | PLAN-004 |
| 2 | Create Render Web Service and managed PostgreSQL; configure env vars | 45 min | PLAN-004 |
| 3 | Run migration and seed on Render PostgreSQL | 15 min | 2 |
| 4 | Verify public health endpoint returns `{"status":"ok"}` | 5 min | 2 |
| 5 | Add `@sentry/node` to backend and `@sentry/react` to frontend | 45 min | 1, 2 |
| 6 | Write `seed.js` with demo data (users, jobs, machines, bookings, ratings, complaints) | 1.5 hr | — |
| 7 | Update `README.md` with demo credentials and deploy instructions | 30 min | 6 |
| 8 | Write Playwright end-to-end tests or document manual walkthrough | 2 hr | 1, 2 |
| 9 | Run `npm audit` and `gitleaks`; fix any findings | 1 hr | — |
| 10 | Final acceptance sweep against all v1.0 success criteria; update `current_state_report.md` | 1 hr | 1–9 |

---

## 6. Risks & mitigations

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| Render free-tier cold starts slow the demo | Medium | Medium | Use a paid tier or keep the service warm with a cron ping |
| Cloudinary/Razorpay sandbox credentials expire | Low | Low | Regenerate before the demo; document rotation steps |
| Security audit reveals critical findings | Low | High | Fix critical issues immediately; document non-critical ones for post-launch |

---

## 7. Success criteria

- [ ] Frontend accessible at a public Vercel URL
- [ ] Backend health endpoint accessible at a public Render URL
- [ ] Sentry captures and displays test errors from both services
- [ ] `npm run seed` populates a complete demo dataset
- [ ] All v1.0 success criteria from `spec.md` are verified
- [ ] Security review shows no critical findings
- [ ] `current_state_report.md` updated
- [ ] Ready for demo by 2026-12-12

---

## 8. References

- `AGENT_MD_v1/spec.md` — Success Criteria (v1.0) and Feature 5
- `AGENT_MD_v1/plan/plans/PLAN-004_multilingual_pwa.md` — prerequisite
- Vercel docs: https://vercel.com/docs
- Render docs: https://render.com/docs
