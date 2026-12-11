# AgroMate Deployment Checklist

## Before deployment

- [ ] Push reviewed source to GitHub; verify `.env` files and all credentials are absent from staged and committed files.
- [ ] Provision Render PostgreSQL and configure its connection URL as the Render Web Service `DATABASE_URL`.
- [ ] Deploy the backend blueprint from `render.yaml`; set `FRONTEND_ORIGIN` to the exact Vercel origin.
- [ ] Keep the generated `JWT_SECRET`; do not copy it into Vite/Vercel variables.
- [ ] Set Gmail and/or Twilio credentials in Render only when the corresponding OTP channel is enabled.
- [ ] Run migrations through the Render pre-deploy step and check the deployment logs for successful migration filenames.
- [ ] Back up PostgreSQL before the first production migration. Resolve any active duplicate bookings manually if migration `015` reports unique-index conflicts; never delete data automatically.
- [ ] Provision the first administrator once using the documented `npm run create-admin` process; unset the provisioning variables afterward.
- [ ] Configure the Vercel project root as `frontend`, install command `npm ci`, build command `npm run build`, and output directory `dist`.
- [ ] Set Vercel `VITE_API_URL` to the deployed Render API URL ending in `/api`; do not set backend secrets in Vercel.
- [ ] Confirm React SPA fallback is active via `frontend/vercel.json`.

## After deployment

- [ ] Verify `GET /api/health` returns success and the Render database is reachable.
- [ ] Verify browser CORS from the deployed Vercel origin and confirm an unconfigured origin is rejected.
- [ ] Exercise registration, login, role permissions, booking request/approval/cancellation, in-person payment reporting and provider confirmation, complaints, and admin actions using test accounts.
- [ ] Verify that OTPs reach real test email/SMS destinations, expired/reused OTPs fail, and provider outages return errors without creating verified accounts.
- [ ] Verify production API responses and logs contain no OTPs, passwords, JWT secrets, or database connection strings.
- [ ] Confirm demo seed is not enabled and no default demo administrator exists.
- [ ] Set up database backups, restore drills, and monitoring/alerting for API and database errors.
- [ ] Review the per-process rate limiter and add shared coordination before deploying multiple API instances.

## Current deployment state

No Render service, PostgreSQL instance, Vercel project, DNS, production credential, or provider integration has been configured or verified by this code change. Hosting and credential steps above remain manual.
