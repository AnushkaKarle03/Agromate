# PLAN-000: Repo, Folder Structure & Security Baseline

**Created:** 2026-12-01
**Status:** In-Progress
**Addresses:** Establish separate `frontend/` and `backend/` applications, a working PostgreSQL schema, environment configuration, security middleware, and automated test runner before any feature code is built.

---

## 1. Context & motivation

This is a greenfield project. The `current_state_report.md` baseline audit shows no deployable code, no CI pipeline, no database schema, and no test harness. Every subsequent plan (001–005) depends on the scaffolding delivered here.

---

## 2. Goals

- **G1:** `backend/` Express app starts, connects to PostgreSQL, and returns `200 OK` on `GET /api/health`.
- **G2:** Initial SQL migration creates tables: `users`, `labourer_profiles`, `machinery`, `jobs`, `job_applications`, `bookings`, `payments`, `ratings`, `complaints`, `notifications`.
- **G3:** `frontend/` Vite + React + Tailwind CSS dev server starts and renders a base shell with React Router.
- **G4:** Jest + Supertest healthcheck test passes in `backend/`.
- **G5:** `.env` and secrets are excluded from version control via `.gitignore`.
- **G6:** Root `README.md` documents local setup for a new contributor.

---

## 3. Non-goals

- No authentication logic — that is PLAN-001.
- No production deployment — that is PLAN-005.
- No feature UI beyond a placeholder shell — that is PLAN-002.

---

## 4. Approach

### 4.1 Backend scaffold

We initialise `backend/` with Express 5, `helmet`, `cors`, `morgan`, `dotenv`, and `pg`. A single `src/app.js` wires middleware and exposes `/api/health`. A centralized error handler catches unhandled rejections.

### 4.2 Database schema

We create a `backend/src/db/migrations/001_initial_schema.sql` file containing `CREATE TABLE` statements for all ten core tables. The migration is run manually via `psql` or an npm script (`npm run migrate`).

### 4.3 Frontend scaffold

We use `npm create vite@latest frontend -- --template react` and add Tailwind CSS with the green/earthy palette tokens defined in `tailwind.config.js`. React Router provides route stubs for `/farmer`, `/labourer`, `/owner`, `/admin`.

### 4.4 Test harness

Jest + Supertest in `backend/` with a single healthcheck smoke test (`app.test.js`).

---

## 5. Task breakdown

| # | Task | Est. | Depends on |
|---|------|------|------------|
| 1 | Verify git init, add root `.gitignore` | 10 min | — |
| 2 | Scaffold `backend/` (`package.json`, Express `app.js`, `.env.example`, middleware) | 30 min | 1 |
| 3 | Write `001_initial_schema.sql` migration with all 10 tables | 1 hr | 2 |
| 4 | Add `npm run migrate` script and run it against local PostgreSQL | 15 min | 3 |
| 5 | Configure Jest + Supertest; write healthcheck test (`app.test.js`) | 30 min | 2 |
| 6 | Scaffold `frontend/` with Vite + React + Tailwind CSS + React Router stubs | 45 min | 1 |
| 7 | Write root `README.md` with local setup instructions | 15 min | 2, 6 |
| 8 | Verify end-to-end: backend health returns 200, frontend dev server renders shell, `npm test` passes | 15 min | 4, 5, 6 |

---

## 6. Risks & mitigations

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| PostgreSQL not installed or misconfigured on dev machine | Medium | High | Provide step-by-step install guide in `README.md`; offer a `docker-compose.yml` as fallback |
| PostGIS extension unavailable | Low | Low | Make PostGIS optional in the migration; add `IF NOT EXISTS` guard |
| Node version mismatch (ESM support) | Low | Medium | Pin `"type": "module"` in `package.json`; document minimum Node 18 requirement |

---

## 7. Success criteria

- [ ] `npm run dev` in `backend/` prints `🚀 Backend listening on http://localhost:3000`
- [ ] `GET /api/health` returns `{"status":"ok"}`
- [ ] `npm test` in `backend/` shows all tests passing
- [ ] `npm run dev` in `frontend/` opens the app at `http://localhost:5173`
- [ ] `git status` shows no `.env` files tracked
- [ ] `README.md` exists with setup instructions

---

## 8. References

- `AGENT_MD_v1/spec.md` — Feature 0 (Pre-Work)
- `AGENT_MD_v1/plan/rules.md` — Authoring conventions
- `AGENT_MD_v1/plan/current_state_report.md` — Baseline audit
