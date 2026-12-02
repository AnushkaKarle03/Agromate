# PLAN-002: Profiles, Job Postings, Machinery Listings & PostGIS Map Search

**Created:** 2026-12-01
**Status:** Draft
**Addresses:** Enable labourers and machinery owners to publish profiles/listings, farmers to post jobs, and all users to search/filter nearby work using PostGIS radius queries and an interactive Leaflet map.

---

## 1. Context & motivation

PLAN-001 delivers authentication and RBAC. Users can register and log in, but there is no content to interact with — no jobs, no labourer profiles, no machinery listings, and no spatial search. This plan adds the core marketplace data layer and the discovery UI.

---

## 2. Goals

- **G1:** Labourer profile CRUD — skills, daily wage, availability dates, location stored as PostGIS `GEOGRAPHY(POINT, 4326)`.
- **G2:** Machinery listing CRUD — title, category, photos (Cloudinary), price per day/hour, operator option, availability, location.
- **G3:** Farmer job posting CRUD — title, required skill, wage offered, work date, location, status.
- **G4:** PostGIS search endpoint using `ST_DWithin` with filters: `radius_km`, `skill`, `max_wage`, `min_rating`, `available_date`, `with_operator`.
- **G5:** Frontend Farmer Search/Filter + Leaflet Map view, Labourer Profile page, Job Discovery page, and Machinery Owner Listing Management page.
- **G6:** All Feature 2 Jest + Supertest tests pass.

---

## 3. Non-goals

- Booking or payment flow — that is PLAN-003.
- Job application accept/reject workflow — that is PLAN-003.
- Multilingual labels — that is PLAN-004.

---

## 4. Approach

### 4.1 Labourer profiles

`backend/src/routes/labourers.js` exposes CRUD on `labourer_profiles`. Location is stored using PostGIS `GEOGRAPHY` type. The profile is linked to the `users` table via `user_id`.

### 4.2 Machinery listings

`backend/src/routes/machinery.js` exposes CRUD on `machinery`. Photos are uploaded to Cloudinary (using the service from PLAN-001). An `availability_dates` JSONB column stores available date ranges.

### 4.3 Job postings

`backend/src/routes/jobs.js` exposes CRUD on `jobs`. Only verified farmers can create jobs. Status values: `open`, `filled`, `cancelled`.

### 4.4 PostGIS search

A shared `backend/src/services/geoSearch.js` module builds parameterised `ST_DWithin` queries. The search endpoint is `GET /api/search` with query params for entity type (`labourer`, `machinery`, `job`), coordinates, radius, and filters.

### 4.5 Frontend

- Leaflet map component (`frontend/src/components/MapView.jsx`) renders OpenStreetMap tiles with clickable pins.
- Farmer sees a search bar + filter sidebar + map on `/farmer/search`.
- Labourer sees nearby open jobs on `/labourer/jobs`.
- Machinery owner manages listings on `/owner/listings`.

---

## 5. Task breakdown

| # | Task | Est. | Depends on |
|---|------|------|------------|
| 1 | Write Jest tests for labourer profile CRUD and permissions | 45 min | PLAN-001 |
| 2 | Implement `routes/labourers.js` CRUD | 1.5 hr | 1 |
| 3 | Write Jest tests for machinery listing CRUD | 45 min | PLAN-001 |
| 4 | Implement `routes/machinery.js` CRUD | 1.5 hr | 3 |
| 5 | Write Jest tests for job posting CRUD | 45 min | PLAN-001 |
| 6 | Implement `routes/jobs.js` CRUD | 1 hr | 5 |
| 7 | Write Jest tests for PostGIS search (radius, filters) | 1 hr | — |
| 8 | Implement `services/geoSearch.js` and `GET /api/search` | 2 hr | 7 |
| 9 | Build frontend MapView component with Leaflet | 1.5 hr | — |
| 10 | Build Farmer Search page, Labourer Jobs page, Owner Listings page | 2 hr | 9 |
| 11 | Run full test suite, fix failures, update `current_state_report.md` | 30 min | 1–10 |

---

## 6. Risks & mitigations

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| PostGIS extension not installed on dev machine | Medium | High | Add `CREATE EXTENSION IF NOT EXISTS postgis;` to migration; document install steps |
| Leaflet map tiles fail on slow connections | Low | Medium | Use skeleton loader; cache tiles in service worker (PLAN-004) |
| Large photo uploads slow down API | Medium | Medium | Enforce max file size (5 MB); use Cloudinary transformations for thumbnails |

---

## 7. Success criteria

- [ ] Farmer can filter labourers within 10 km by skill, availability, wage, and rating
- [ ] Machinery owners can upload photos and toggle operator availability
- [ ] Labourers see nearby open jobs matching their skills
- [ ] All Feature 2 Jest + Supertest tests pass
- [ ] `current_state_report.md` updated

---

## 8. References

- `AGENT_MD_v1/spec.md` — Feature 2 (Profiles, Job Postings, Machinery Listings)
- `AGENT_MD_v1/plan/plans/PLAN-001_auth_rbac.md` — prerequisite
