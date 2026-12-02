# PLAN-003: Bookings, Payments, Ratings & Admin Moderation

**Created:** 2026-12-01
**Status:** Draft
**Addresses:** End-to-end job applications, booking with atomic availability locks, Razorpay payment integration, post-completion ratings, and Admin complaint/dispute handling.

---

## 1. Context & motivation

PLAN-002 delivers profiles, listings, and search. Users can find each other but cannot apply for jobs, book labour/machinery, pay, rate, or file complaints. This plan adds the full transaction lifecycle.

---

## 2. Goals

- **G1:** Labourer can apply to a job via `POST /api/jobs/:id/apply`; duplicate applications return `409 Conflict`.
- **G2:** Farmer can send a booking request to a labourer or machinery owner for a target date.
- **G3:** Accepting a booking atomically locks availability for that date; conflicting bookings return `409 Conflict`.
- **G4:** Booking status transitions: `pending → accepted → completed` or `pending → rejected` or `accepted → cancelled`.
- **G5:** Razorpay sandbox payment: create order, verify signature, persist status (`pending`, `paid`, `failed`, `refunded`). Cash/UPI-in-person also supported.
- **G6:** Rating endpoint (`POST /api/bookings/:id/rating`) succeeds only when booking status is `completed` and once per participant.
- **G7:** Complaint endpoint (`POST /api/complaints`) linked to a `booking_id`; Admin can view, resolve disputes, mark payments as `refunded`, suspend users, and remove fake posts/reviews.
- **G8:** In-app notification records created on each state change; `GET /api/notifications` and `PATCH /api/notifications/:id/read`.
- **G9:** Frontend: Booking Tracker, Application Inbox, Payment modal, Rating form, Complaint form, Notification Bell, Admin Moderation dashboard.
- **G10:** All Feature 3 and Feature 4 Jest + Supertest tests pass.

---

## 3. Non-goals

- Real Razorpay production keys or live payments — sandbox/test mode only.
- Push notifications (Firebase Cloud Messaging) or SMS — that is PLAN-004.
- Multilingual UI — that is PLAN-004.

---

## 4. Approach

### 4.1 Job applications

`POST /api/jobs/:id/apply` inserts into `job_applications` with a `UNIQUE(job_id, labourer_id)` constraint. The DB constraint handles deduplication; the API catches the unique-violation error and returns `409`.

### 4.2 Bookings & availability locks

Booking creation wraps in a PostgreSQL transaction:
1. Check `SELECT … FOR UPDATE` on the target's availability for the requested date.
2. If available, insert into `bookings` with status `pending`.
3. On accept, mark the date unavailable and reject any conflicting pending bookings.

### 4.3 Payments

We integrate `razorpay` npm package in `backend/src/services/razorpay.js`. Endpoints: `POST /api/payments/create-order`, `POST /api/payments/verify`. Cash/UPI-in-person is a manual status update by the farmer.

### 4.4 Ratings

`POST /api/bookings/:id/rating` checks `booking.status === 'completed'` and `NOT EXISTS` for a prior rating by the same user. On insert, we recompute the target's `avg_rating` via a trigger or application-level query.

### 4.5 Complaints & Admin moderation

`POST /api/complaints` creates a complaint linked to a `booking_id`. Admin endpoints in `routes/admin.js` (extending PLAN-001) allow viewing complaints with linked booking/payment data, resolving disputes, suspending users, and deleting fake content.

### 4.6 Notifications

A `notifications` table stores records with `user_id`, `type`, `message`, `is_read`, `created_at`. Notifications are created by service functions whenever a state change occurs (application, booking accept/reject, payment, etc.).

---

## 5. Task breakdown

| # | Task | Est. | Depends on |
|---|------|------|------------|
| 1 | Write Jest tests for job application (create, duplicate 409) | 30 min | PLAN-002 |
| 2 | Implement `POST /api/jobs/:id/apply` | 45 min | 1 |
| 3 | Write Jest tests for booking creation, accept, reject, cancel, complete, double-booking 409 | 1 hr | PLAN-002 |
| 4 | Implement booking routes with PostgreSQL transaction locking | 2 hr | 3 |
| 5 | Write Jest tests for Razorpay order creation and signature verification | 45 min | — |
| 6 | Implement `services/razorpay.js` and payment routes | 1.5 hr | 5 |
| 7 | Write Jest tests for rating (completed-only, once-per-user) | 30 min | — |
| 8 | Implement `POST /api/bookings/:id/rating` | 45 min | 7 |
| 9 | Write Jest tests for complaint creation and admin moderation | 30 min | — |
| 10 | Implement complaint routes and extend admin routes | 1 hr | 9 |
| 11 | Implement `notifications` table, service, and API | 1 hr | — |
| 12 | Build frontend: Booking Tracker, Application Inbox, Payment modal, Rating form, Complaint form, Notification Bell, Admin Moderation dashboard | 3 hr | 2, 4, 6, 8, 10, 11 |
| 13 | Run full test suite, fix failures, update `current_state_report.md` | 30 min | 1–12 |

---

## 6. Risks & mitigations

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| Race condition on double-booking | Medium | High | Use `SELECT … FOR UPDATE` inside a serializable transaction |
| Razorpay sandbox API changes | Low | Medium | Pin SDK version; mock in tests |
| Rating manipulation (fake ratings) | Medium | Medium | Enforce completed-booking + once-per-user constraint at DB level |

---

## 7. Success criteria

- [ ] Duplicate job application returns `409`
- [ ] Double-booking for the same date returns `409`
- [ ] Rating a non-completed booking returns `400`
- [ ] Razorpay sandbox payment shows correct status
- [ ] Admin can resolve complaints and suspend users
- [ ] Notifications appear on each state change
- [ ] All Feature 3 + Feature 4 Jest + Supertest tests pass
- [ ] `current_state_report.md` updated

---

## 8. References

- `AGENT_MD_v1/spec.md` — Feature 3 (Bookings) and Feature 4 (Payments, Ratings, Moderation)
- `AGENT_MD_v1/plan/plans/PLAN-002_profiles_jobs_search.md` — prerequisite
