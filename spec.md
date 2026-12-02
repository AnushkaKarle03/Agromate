# [Project Name] — Project Specification

> **Version:** 1.0
> **Created:** YYYY-MM-DD
> **Last Updated:** YYYY-MM-DD
> **Status:** 🟡 In Planning
>
> **Tip:** Use `AGENT_MD/spec_init.md` to generate this file from a brain dump rather than filling it in manually.
>
> Living document — the AI agent updates **Codebase Inventory**, **Decision Log**, and **Current Focus**
> at the end of every working session. Do not edit those sections manually.

---

## Current Focus
<!-- The agent updates this at the start of each session. -->
<!-- Humans: glance here to see what is actively being worked on. -->

- Nothing started yet — spec v1.0 just created.

---

## ⚠️ Critical Pre-Work (Do Before Any Feature Work)

<!-- List any blocking tasks: security issues, credential rotation, dependency updates. -->
<!-- Delete this section once all items are complete. -->

- [ ] _Example: rotate exposed API keys and remove from git history_
- [ ] _Example: update critical dependencies with known CVEs_

---

## Project Overview

<!-- One or two paragraphs describing what the project does and why it exists. -->

AgroMate is a secure, mobile‑friendly web platform that connects farmers, agricultural labourers, machinery owners, and an admin to simplify hiring farm workers and renting farming machinery. It provides a centralized marketplace where users can post jobs, search for labour or equipment, book, pay, and manage bookings—all via a lightweight UI designed for low‑bandwidth, rural phone usage.

### Problem Statement

<!-- What pain does this solve and for whom? One focused paragraph. -->

Farmers in rural areas often cannot find suitable labour or machinery at the right time because they rely on informal contacts and middlemen, leading to delays, higher costs, and unreliable service. Labourers and machinery owners struggle to find steady, well‑matched work, resulting in under‑employment and income uncertainty. The lack of a centralized, mobile‑friendly marketplace hampers efficient matching, scheduling, and payment, especially for users with limited technical skills and low‑bandwidth connections.

### Target Users

<!-- Who uses this? What are their goals? What do they need most? -->

- **Farmers** – need to post job requirements, find suitable labour and machinery, book, pay, and track bookings via a simple mobile UI.
- **Agricultural Labourers** – need to showcase skills, set availability and rates, browse jobs, accept work, and receive ratings after completing jobs.
- **Machinery Owners** – need to list equipment for rent, set pricing, manage availability, and receive payments.
- **Admin** – needs to verify users, moderate content, manage complaints, and oversee bookings and payments.

### Current Operational Reality (as of YYYY-MM-DD)

<!-- What actually works today? What is deployed? What is in progress? -->
<!-- If this is a greenfield project, say so. -->

This is a greenfield project. No codebase or deployment exists yet; we are starting from scratch with only this specification document and the initial repository structure.

---

## Success Criteria (v1.0)

<!-- How do we know v1.0 is done? Make each criterion testable — pass/fail. -->

- [ ] All four roles can log in with OTP and see only their own screens.
- [ ] Farmers can filter labourers, send a request and the labourer can accept it.
- [ ] No double‑booking of the same labourer or machine for any date.
- [ ] Ratings are recorded only after a completed booking.
- [ ] Complaints are visible to the admin and can be addressed.
- [ ] A test payment shows the correct status (pending, paid, failed, refunded).
- [ ] UI works on phones in three languages.
- [ ] The app is deployed and accessible via a public URL.

---

## Constraints & Non-Negotiables

<!-- Anything the team cannot change: budget, compliance, deadlines, team size. -->

- **Team:** _[e.g., 2 developers, part-time]_
- **Timeline:** _[e.g., MVP in 8 weeks]_
- **Budget:** _[e.g., infrastructure must stay under $50/month]_
- **Compliance:** _[e.g., GDPR, SOC2, none]_
- **Non-negotiables:** _[e.g., must work offline, must support mobile browsers]_

---

## Tech Stack

### Current (what exists today)

| Layer | Technology | Notes |
|---|---|---|
| — | — | Greenfield project – no existing stack |


### Target (what we are building toward)

| Layer | Technology | Notes |
|---|---|---|
| Frontend | React.js (Next.js if SEO needed) | Component‑based UI, reusable job/worker cards |
| Styling | Tailwind CSS | Rapid responsive, mobile‑first design |
| Backend | Node.js with Express | Single‑language stack, handles many small requests |
| Database | PostgreSQL with PostGIS | Relational data, geo‑queries for proximity |
| Authentication | Firebase Auth or Node OTP service (JWT) | Phone OTP login, role‑based JWT sessions |
| Maps & Location | Google Maps API or OpenStreetMap with Leaflet | Visualise job/worker locations; Leaflet free |
| Notifications | Firebase Cloud Messaging + SMS (MSG91 or Twilio) | Push for internet users, SMS for low‑bandwidth |
| Payments | Razorpay (UPI) | Popular in India, simple API, supports UPI |
| Multi‑language | i18next | Marathi, Hindi, English support |
| Hosting | Vercel (frontend); Render or AWS (backend & DB) | Scalable hosting per component |
| File Storage | Cloudinary or AWS S3 | Media uploads, CDN, cost‑effective |

---

## Architectural Principles

<!-- These are the rules the AI agent follows when making technical decisions. -->
<!-- Add, remove, or modify to match your project's philosophy. -->

- **API-first**: every capability exposed as a versioned REST endpoint
- **Async throughout**: no blocking I/O in request handlers
- **DB-primary**: the database is the authoritative data store; filesystem for artefacts only
- **TDD**: write tests before implementation; aim for >80% coverage on core logic
- _[Add your own principles here]_

---

## Codebase Inventory

<!-- The agent updates this table when files are created, moved, or deleted. -->
<!-- Do not edit manually — let the agent maintain it. -->

| File | Role | Status | Last Updated |
|---|---|---|---|
| `AGENT_MD/spec.md` | Living project specification | ✅ Active | YYYY-MM-DD |
| `AGENT_MD/plan/rules.md` | AI agent authoring conventions | ✅ Active | YYYY-MM-DD |
| _`src/main.py`_ | _Entrypoint_ | _✅ Active_ | _—_ |

---

<!-- Feature Index removed -->
| # | Feature | Status | Priority | Notes |
|---|---|---|---|---|
| 0 | Pre-Work: Setup, Architecture & Tooling | ✅ Complete | P0 | Next.js 14, TypeScript, Prisma, Vitest, CI, Docker Compose |
| 1 | User Authentication & Role Profiles | ✅ Complete | P0 | Registration, login, bcrypt, JWT sessions, profile forms |
| 2 | Labour Requirement Posting & Management | ✅ Complete | P0 | JobPost model, CRUD API, activity chips, Farmer Dashboard |
| 3 | Job Discovery, Search & Application | ✅ Complete | P0 | Discovery feed, filters, 1-tap apply, deduplication |
| 4 | Application Review, Direct Hiring & Alerts | ✅ Complete | P0 | Masked phone numbers, Accept/Reject, Call/WhatsApp, auto-close |
| 5 | Multilingual UI & PWA Offline-Support | [ ] | P2 | Planned next |

---

## Known Issues & Technical Debt

<!-- Agent appends issues discovered during implementation. Humans can add items too. -->

- _Example: API rate limiting not implemented — risk of abuse at scale_
- _Example: Test suite has 3 flaky tests related to timing_

---

## Known Unknowns

<!-- Deliberately undecided. Revisit as the project matures. -->

- _[Something uncertain — e.g., "Final choice of auth provider not made"]_

---

## Decision Log

<!-- The agent appends one row here at the end of every session. -->
<!-- Do not edit manually — let the agent maintain it. -->

| Date | Decision | Rationale | Alternatives Considered |
|---|---|---|---|
| YYYY-MM-DD | Created v1.0 spec.md | Project initialisation | n/a |

---

---

# FEATURE 0 — Pre-Work: Repo, Folder Structure & Security Baseline

## Goal

Establish separate `frontend/` and `backend/` applications, a working PostgreSQL + PostGIS schema, environment configuration, security middleware, and automated test runner before any feature code is built.

## Tasks

- [ ] Verify/initialize git setup and create root `.gitignore`
- [ ] Scaffold `backend/` (`package.json`, Express `app.js`/`server.js`, `.env.example`, `helmet`, `cors`, `morgan`, centralized error handler)
- [ ] Set up PostgreSQL + PostGIS connection pool and initial SQL schema/migrations covering `users`, `labourer_profiles`, `machinery`, `jobs`, `job_applications`, `bookings`, `payments`, `ratings`, `complaints`, and `notifications`
- [ ] Configure Cloudinary upload helper and Jest + Supertest test harness with a passing healthcheck test
- [ ] Scaffold `frontend/` with Vite + React + Tailwind CSS (green/earthy palette tokens), React Router, and `.env.example`
- [ ] Create root `README.md` with local setup instructions

## Verification

- `backend/` health endpoint (`GET /api/health`) returns `200 OK` and verifies PostgreSQL + PostGIS connectivity
- `npm test` in `backend/` passes the smoke test
- `frontend/` dev server starts cleanly and renders the base shell
- No `.env` or secret keys are tracked by git

---

# FEATURE 1 — Auth, OTP/Password Login, RBAC & Admin Verification

## Goal

Provide secure registration and login (custom Node OTP and password) with JWT role-based access control, profile + ID document uploads, and an Admin verification gate that blocks unverified users from posting or booking.

## Existing Code to Reference
<!-- Agent: load these files into context at the start of the session for this feature. -->

- `backend/src/app.js`
- `backend/src/db/migrations/`

## Tasks

- [ ] Implement `/api/auth/register`, `/api/auth/request-otp`, `/api/auth/verify-otp`, `/api/auth/login` (phone + password), and `/api/auth/me`
- [ ] Hash passwords and OTP codes with `bcrypt`; enforce OTP expiry and attempt limits; issue signed JWTs containing `userId` and `role`
- [ ] Implement Cloudinary upload endpoint/flow for profile photos and ID verification documents
- [ ] Add `authenticate`, `requireRole(...)`, and `requireVerified` middleware; block unverified farmers, labourers, and machinery owners from posting or booking (`403`)
- [ ] Implement Admin endpoints (`GET /api/admin/verifications`, `PATCH /api/admin/verifications/:userId`) to approve or reject user verification with optional rejection reason
- [ ] Build frontend Login/Register (OTP + Password tabs), Profile & ID upload screen, and Admin Verification Queue page
- [ ] Write Jest + Supertest tests for OTP login, password login, invalid/expired OTP, role access (`401`/`403`), and verification gate enforcement

## Acceptance Criteria

- [ ] User can register in any non-admin role, upload an ID document, and log in via OTP or password
- [ ] Unverified user receives `403` when attempting to post a job, list machinery, apply, or send a booking request
- [ ] After Admin approves verification, the same user can immediately access posting/booking endpoints
- [ ] All Feature 1 Jest + Supertest tests pass

---

# FEATURE 2 — Profiles, Job Postings, Machinery Listings & PostGIS Map Search

## Goal

Enable labourers and machinery owners to publish profiles/listings, farmers to post jobs, and users to search and filter nearby work, workers, and machinery using PostgreSQL PostGIS radius queries and an interactive OpenStreetMap + Leaflet view.

## Existing Code to Reference

- `backend/src/middleware/`
- `frontend/src/api/`

## Tasks

- [ ] Implement labourer profile CRUD (`skills`, `daily_wage`, `availability_dates`, `location` lat/lng stored as PostGIS point)
- [ ] Implement machinery listing CRUD (`title`, `category`, `photos` via Cloudinary, `price_per_day`/`hour`, `with_operator_option`, `availability`, `location`)
- [ ] Implement farmer job posting CRUD (`title`, `required_skill`, `wage_offered`, `work_date`, `location`, `status`)
- [ ] Implement PostGIS search endpoints using `ST_DWithin` + distance calculation (`radius_km`, `skill`, `max_wage`, `min_rating`, `available_date`, `with_operator`)
- [ ] Build frontend Farmer Search/Filter + Leaflet Map view, Labourer Profile & Job Discovery pages, and Machinery Owner Listing Management pages
- [ ] Write Jest + Supertest tests for CRUD permissions, PostGIS radius accuracy, and filter combinations

## Acceptance Criteria

- [ ] Farmer can filter labourers within e.g. 10 km by skill, availability, wage, and rating, and see accurate distances and map pins
- [ ] Machinery owners can upload machine photos and toggle operator availability
- [ ] Labourers see nearby open jobs matching their location/skills
- [ ] All Feature 2 Jest + Supertest tests pass

---

# FEATURE 3 — Bookings, Availability Locks & In-App Notifications

## Goal

Support end-to-end job applications, direct labourer bookings, and machinery rentals with atomic server-side availability locking so double bookings and duplicate applications are impossible, plus real in-app notifications.

## Existing Code to Reference

- `backend/src/services/`
- `frontend/src/pages/`

## Tasks

- [ ] Implement `POST /api/jobs/:id/apply` with unique constraint preventing duplicate applications by the same labourer to the same job
- [ ] Implement booking/rental request endpoints for farmer → labourer and farmer → machinery (with/without operator) for a target date
- [ ] Implement `accept` / `reject` / `cancel` / `complete` booking transitions inside PostgreSQL transactions: accepting a booking marks that labourer or machine unavailable for that date and rejects/blocks conflicting overlapping bookings (`409 Conflict`)
- [ ] Implement DB-backed `notifications` table + API (`GET /api/notifications`, `PATCH /api/notifications/:id/read`) triggered on job applications, booking requests, accept/reject, and verification updates
- [ ] Build frontend Booking Tracker (Farmer), Requests & Applications Inbox (Labourer/Machinery Owner), and Notification Bell/Drawer
- [ ] Write Jest + Supertest tests for duplicate application prevention, atomic double-booking prevention, and state transitions

## Acceptance Criteria

- [ ] Duplicate job application by the same labourer returns `409`
- [ ] Once a labourer or machine accepts a booking for date `D`, any second booking/acceptance for date `D` is rejected cleanly (`409`)
- [ ] Both parties see live status changes and in-app notifications across all booking states (`pending` → `accepted`/`rejected` → `completed`)
- [ ] All Feature 3 Jest + Supertest tests pass

---

# FEATURE 4 — Payments, Post-Booking Ratings & Admin Moderation/Disputes

## Goal

Add payment tracking (Razorpay sandbox + cash/UPI-in-person), post-completion-only ratings, and complaint/dispute handling with Admin moderation tools.

## Existing Code to Reference

- `backend/src/services/` (booking service)
- `backend/src/routes/`

## Tasks

- [ ] Implement payment endpoints: create Razorpay test-mode order & verify signature, or record cash/UPI-in-person payment; persist statuses (`pending`, `paid`, `failed`, `refunded`)
- [ ] Implement rating endpoint (`POST /api/bookings/:id/rating`) enforced to succeed only when booking status is `completed` and once per participant; recompute average rating on profile/listing
- [ ] Implement complaint endpoints (`POST /api/complaints` linked to a `booking_id`, `GET /api/complaints/my`) for no-shows, machine damage, or payment disputes
- [ ] Implement Admin moderation endpoints to view complaints + linked booking/payment logs, resolve disputes (including marking payment `refunded` or suspending users), and remove fake job posts or reviews
- [ ] Build frontend Payment modal/status view, Rating form (shown only on completed bookings), Complaint form, and Admin Moderation/Dispute dashboard
- [ ] Write Jest + Supertest tests for Razorpay test verification/payment status transitions, completed-only rating rule, and admin moderation actions

## Acceptance Criteria

- [ ] Attempting to rate a `pending` or `accepted` booking returns `400`/`403`; rating a `completed` booking updates the target's average rating
- [ ] Farmers can pay via Razorpay sandbox or mark cash/UPI-in-person, with accurate payment status badges
- [ ] Admin can inspect the linked booking record for any complaint, resolve it, and delete fake posts/reviews
- [ ] All Feature 4 Jest + Supertest tests pass

---

# FEATURE 5 — Multilingual UI (EN/HI/MR), PWA, Seed Data & Demo Polish

## Goal

Make AgroMate accessible in English, Hindi, and Marathi with an earthy, large-button mobile UX, offline-resilient PWA installation, seeded village/district demo data, and verified end-to-end demo readiness by 12 December 2026.

## Existing Code to Reference

- `frontend/src/i18n/`
- `backend/src/db/seed.js`

## Tasks

- [ ] Complete `en.json`, `hi.json`, and `mr.json` `i18next` translation files and language switcher persisted in user preference/localStorage
- [ ] Audit mobile responsiveness, large touch targets, green/earthy theme consistency, and graceful offline/slow-network error banners
- [ ] Configure PWA manifest, app icons, and service worker caching for app shell & static assets
- [ ] Build `backend/src/db/seed.js` creating demo Farmer, Labourer, Machinery Owner, and Admin accounts (with realistic geo-coordinates, sample jobs, machines, bookings, ratings, and complaints)
- [ ] Document demo credentials and step-by-step setup/run commands in root `README.md`
- [ ] Run full backend Jest test suite and execute end-to-end manual UI walkthrough of every button and role workflow (optional: deploy frontend to Vercel & backend/DB to Render if time permits)

## Acceptance Criteria

- [ ] Language switcher cleanly translates navigation, buttons, forms, and status labels across English, Hindi, and Marathi
- [ ] App passes browser PWA installability check and handles offline states gracefully
- [ ] Running `seed.js` populates a complete, ready-to-demo dataset with printed demo credentials
- [ ] Full Jest suite passes and every v1.0 Success Criterion is verified before 2026-12-12

---