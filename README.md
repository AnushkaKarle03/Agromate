# AgroMate

AgroMate is a mobile-friendly agricultural marketplace for farmers, labourers, and machinery owners. Users can discover services, publish jobs, respond to job requests, request bookings, report in-person payments for provider confirmation, rate completed bookings, and raise complaints.

## Technology

- Frontend: React 19, Vite, Tailwind CSS, React Router dependency not currently used, i18next
- Backend: Node.js (ES modules), Express 5, JWT, bcryptjs, Nodemailer, Twilio
- Database: PostgreSQL with ordered SQL migrations
- Hosting targets: Vercel (frontend), Render Web Service and PostgreSQL (backend)

Payment records currently support cash and in-person UPI only. Farmers report payment and the provider confirms receipt before it is marked paid. No online payment gateway is integrated.

## Project layout

```text
backend/src/app.js              Express API and health check
backend/src/routes/             Authentication, marketplace, jobs, bookings, admin APIs
backend/src/services/           OTP delivery and notifications
backend/src/db/                 PostgreSQL pool and migration runner
backend/scripts/                Safe test runner and first-admin provisioning
database/migrations/            Ordered, tracked PostgreSQL migrations
database/seed.mjs               Explicitly enabled local demo data only
frontend/src/                   React application, pages, API client, translations
frontend/vercel.json            SPA route fallback
render.yaml                     Render Web Service blueprint
```

## Local installation

Requires Node.js 20+ and PostgreSQL 14+.

1. Copy `backend/.env.example` to `backend/.env`, set a local PostgreSQL connection string and a unique JWT secret (at least 32 characters), and leave `NODE_ENV=development`.
2. Set `FRONTEND_ORIGIN=http://localhost:5173`.
3. Install dependencies with `npm ci` in both `backend/` and `frontend/`.
4. Create an empty local database, then from `backend/` run `npm run migrate`.
5. Start the API with `npm run dev` in `backend/`; it listens on `PORT` (default 3000).
6. Copy `frontend/.env.example` to `frontend/.env.local`; set `VITE_API_URL=http://localhost:3000/api`.
7. Start the UI with `npm run dev` in `frontend/`; Vite serves it at port 5173.

Do not copy production credentials into frontend environment files. Only `VITE_API_URL` is needed by the browser build.

## Environment variables

Backend variables:

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection URL |
| `JWT_SECRET` | Yes in production | JWT signing secret; use a random value of at least 32 characters |
| `FRONTEND_ORIGIN` | Yes in production | Comma-separated exact allowed frontend origins |
| `PORT` | No | Render-provided listener port; defaults to 3000 locally |
| `PG_POOL_MAX` | No | PostgreSQL pool size, 1–50; defaults to 10 |
| `EMAIL_USER`, `EMAIL_APP_PASSWORD` | For Gmail OTP | Gmail address and Google App Password |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER` | For SMS OTP | Twilio credentials and sender number |
| `DEFAULT_COUNTRY_CODE` | No | Country prefix for local 10-digit phone numbers; defaults to `+91` |
| `TEST_DATABASE_URL` | For integration tests | Dedicated PostgreSQL database with `test` in its database name |
| `AGROMATE_ALLOW_DEMO_SEED`, `DEMO_PASSWORD` | Local demo only | Explicit local seeding gate and strong local demo password |
| `ADMIN_NAME`, `ADMIN_PHONE`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | First admin only | One-time administrator provisioning values |

Hosting-provider environment variables take precedence over `.env`. Production startup fails with a configuration error if `DATABASE_URL`, `JWT_SECRET`, or `FRONTEND_ORIGIN` is absent or invalid. Never commit `.env` files.

## Database

The migration runner creates `schema_migrations`, applies only pending migrations in transactions, and uses a PostgreSQL advisory lock. Run migrations separately from the API:

```sh
cd backend
npm run migrate
```

The migration details, legacy-database handling, and safe rollback guidance are in [`database/migrations/README.md`](database/migrations/README.md). Back up production PostgreSQL before applying schema changes.

### First administrator

After migrations complete, securely set `ADMIN_NAME`, `ADMIN_PHONE`, `ADMIN_EMAIL` (optional), and a unique strong `ADMIN_PASSWORD` in the backend process environment. Run `npm run create-admin` once from `backend/`. The command refuses to create an administrator if one already exists and does not print credentials. Remove/unset the provisioning variables afterward. Never use seed data to provision a production administrator.

### Local demo data

Demo seeding is disabled by default and always refuses `NODE_ENV=production`. Set `AGROMATE_ALLOW_DEMO_SEED=true` and a strong `DEMO_PASSWORD` only in a disposable local database, then run `npm run seed` from `backend/`. The seed script does not delete records, overwrite existing user credentials, or create an admin.

## Email and SMS OTP

For Gmail, enable 2-Step Verification and create an App Password; configure `EMAIL_USER` and `EMAIL_APP_PASSWORD`. For Twilio, configure the Account SID, Auth Token, and verified sender number. OTP delivery returns a service-unavailable error if the requested production provider is not configured; development-only fallback codes are not returned by production APIs. Set real provider credentials only in the backend host's secret environment settings.

## Run and validate

```sh
# Backend integration tests migrate and use only TEST_DATABASE_URL.
cd backend
npm test

# Frontend production build and existing static checks.
cd ../frontend
npm run build
npm run check:translations
npm run check:offline
npm run check:pwa
```

Integration tests delete their reserved fixture users, so `TEST_DATABASE_URL` must point to a dedicated database whose name contains `test`; the test runner refuses other database names. No frontend unit-test runner is currently configured.

The API health endpoint is `GET /api/health`; it returns success only when PostgreSQL is reachable.

## GitHub

Create a private or public GitHub repository according to your data and collaboration needs, then from the project root:

```sh
git add .
git commit -m "Prepare AgroMate for deployment"
git branch -M main
git remote add origin https://github.com/OWNER/REPOSITORY.git
git push -u origin main
```

Check `git status` and the staged file list before pushing. Never stage `.env` files or credentials.

## Render backend and PostgreSQL

1. Create a Render PostgreSQL instance and a Web Service from this repository's `render.yaml`.
2. Set the Web Service `DATABASE_URL` from the Render PostgreSQL connection details and `FRONTEND_ORIGIN` to the exact deployed Vercel origin.
3. Keep the generated `JWT_SECRET`; set Gmail/Twilio secrets only if those integrations are required.
4. The blueprint runs `npm ci`, applies migrations in the pre-deploy step, starts `npm start`, and checks `/api/health`.
5. Provision the first administrator using the secure one-time process above.

Render URLs and database credentials are deployment-specific and are not hardcoded in the repository. Confirm a successful health check before routing users to the service.

## Vercel frontend

1. Import the repository in Vercel and set the project root directory to `frontend`.
2. Use `npm ci` for install, `npm run build` for build, and `dist` as output.
3. Set `VITE_API_URL` to the deployed Render API URL ending in `/api`.
4. Set the backend `FRONTEND_ORIGIN` to the deployed Vercel origin; redeploy the backend after changing it.
5. The included Vercel rewrite sends client-side routes to `index.html`.

Vite variables are public browser values. Never put database credentials, JWT secrets, Gmail passwords, Twilio tokens, or other secrets in `VITE_*` variables.

## Troubleshooting

- **API fails to start in production:** Set `DATABASE_URL`, `JWT_SECRET` (32+ characters), and a valid `FRONTEND_ORIGIN`.
- **Health endpoint returns 503:** Check the Render database status, connection URL, network access, and migration state. Do not paste connection strings into logs or issue reports.
- **Browser reports CORS errors:** `FRONTEND_ORIGIN` must exactly match the deployed site origin, including scheme and any custom domain.
- **OTP returns 503:** Configure Gmail or Twilio backend credentials for the selected channel; provider credentials are not included in this repository.
- **Integration tests stop before running:** Configure `TEST_DATABASE_URL` to an isolated database with `test` in its name.
- **Migration fails on a unique index:** The runner preserves existing records and stops. Review conflicting booking rows manually after a backup; do not delete production data to force deployment.

## Reports

- [`PROJECT_AUDIT_REPORT.md`](PROJECT_AUDIT_REPORT.md)
- [`SECURITY_AUDIT_REPORT.md`](SECURITY_AUDIT_REPORT.md)
- [`TEST_REPORT.md`](TEST_REPORT.md)
- [`DEPLOYMENT_CHECKLIST.md`](DEPLOYMENT_CHECKLIST.md)
- [`FINAL_PROJECT_STATUS.md`](FINAL_PROJECT_STATUS.md)
