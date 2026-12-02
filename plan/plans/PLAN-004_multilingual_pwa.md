# PLAN-004: Multilingual UI (EN/HI/MR), PWA & Offline Support

**Created:** 2026-12-01
**Status:** Draft
**Addresses:** Make AgroMate accessible in English, Hindi, and Marathi with a Progressive Web App (PWA) shell, offline caching, and SMS OTP fallback for low-bandwidth users.

---

## 1. Context & motivation

PLAN-003 delivers a fully functional marketplace. However, the UI is English-only, requires a constant internet connection, and OTP delivery is console-logged. This plan adds multi-language support via `i18next`, converts the React app to a PWA with service-worker caching, and integrates SMS delivery for OTP.

---

## 2. Goals

- **G1:** `i18next` integration with language bundles `en.json`, `hi.json`, `mr.json`; language switcher persisted in localStorage.
- **G2:** Every user-facing string (navigation, buttons, forms, status labels, error messages) translates cleanly when language is switched.
- **G3:** PWA manifest (`manifest.json`), app icons, and Workbox service worker cache the app shell and static assets.
- **G4:** After going offline, the last-fetched job list, profile, and dashboard remain viewable.
- **G5:** Lazy-loaded images, skeleton loaders, and graceful offline/slow-network error banners for low-bandwidth resilience.
- **G6:** SMS OTP delivery via MSG91 or Twilio for users without internet (backend integration).
- **G7:** `README.md` updated with PWA build/preview instructions.

---

## 3. Non-goals

- Native mobile app (Android/iOS) — out of scope.
- Background sync for offline form submissions — deferred to a future iteration.
- Full offline CRUD — only read-cached data is available offline.

---

## 4. Approach

### 4.1 i18next setup

We add `i18next`, `react-i18next`, and `i18next-browser-languagedetector` to `frontend/`. Translation files live in `frontend/src/i18n/locales/{en,hi,mr}.json`. A `<LanguageSwitcher>` component in the header lets the user pick a language; the choice is stored in `localStorage`.

### 4.2 Translation workflow

We extract every hardcoded string from existing components and replace them with `t('key')` calls. The `en.json` file serves as the master; `hi.json` and `mr.json` are translations of the same keys.

### 4.3 PWA conversion

We add a `public/manifest.json` with app name, icons, theme colour, and `display: "standalone"`. We configure Workbox (via `vite-plugin-pwa`) to precache the app shell and runtime-cache API responses with a stale-while-revalidate strategy.

### 4.4 Offline resilience

Skeleton loaders replace content areas while data is loading. If the network is unavailable, a banner says "You are offline — showing cached data." Images are lazy-loaded with `loading="lazy"`.

### 4.5 SMS OTP

We add an SMS provider (MSG91 or Twilio) in `backend/src/services/sms.js`. The `/api/auth/request-otp` endpoint calls this service when `process.env.SMS_PROVIDER` is set; otherwise it falls back to console logging.

---

## 5. Task breakdown

| # | Task | Est. | Depends on |
|---|------|------|------------|
| 1 | Install `i18next`, `react-i18next`, `i18next-browser-languagedetector` | 15 min | PLAN-003 |
| 2 | Create `en.json` master translation file; extract all hardcoded strings | 2 hr | 1 |
| 3 | Create `hi.json` and `mr.json` translations | 1.5 hr | 2 |
| 4 | Build `<LanguageSwitcher>` component and wire into Header | 30 min | 1 |
| 5 | Add `manifest.json`, app icons, configure `vite-plugin-pwa` with Workbox | 1 hr | — |
| 6 | Add skeleton loaders and offline banner component | 1 hr | — |
| 7 | Lazy-load images with `loading="lazy"` across all listing/card components | 30 min | — |
| 8 | Implement `services/sms.js` (MSG91 or Twilio) and wire into OTP endpoint | 1 hr | — |
| 9 | Update `README.md` with PWA build/preview instructions | 15 min | 5 |
| 10 | Test: language switch, offline mode, SMS OTP in dev, update `current_state_report.md` | 45 min | 1–9 |

---

## 6. Risks & mitigations

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| Translation quality (Hindi/Marathi) | Medium | Medium | Have a native speaker review translations before launch |
| Service worker caching stale data | Medium | Low | Use stale-while-revalidate strategy; show "New version available" toast |
| SMS provider cost in production | Low | Medium | Use console logging in dev; set SMS provider as optional env var |

---

## 7. Success criteria

- [ ] Language switcher translates every screen in English, Hindi, and Marathi
- [ ] Browser PWA installability check passes
- [ ] Offline mode shows cached data with an offline banner
- [ ] SMS OTP is delivered when `SMS_PROVIDER` env var is set
- [ ] `README.md` documents PWA build steps
- [ ] `current_state_report.md` updated

---

## 8. References

- `AGENT_MD_v1/spec.md` — Feature 5 (Multilingual UI & PWA)
- `AGENT_MD_v1/plan/plans/PLAN-003_bookings_payments.md` — prerequisite
