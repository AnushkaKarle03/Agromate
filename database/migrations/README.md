# Database migrations

Run `npm run migrate` from `backend/` after setting `DATABASE_URL`. Migrations are applied in filename order, each migration and its history record are committed in one transaction, and a PostgreSQL advisory lock prevents two deploys from applying the same migration concurrently. The web server does not run migrations at startup.

The runner records successful filenames in `schema_migrations`. Existing databases with the complete legacy schema are adopted without re-running historical migrations; incomplete legacy schemas apply the idempotent migrations that remain pending. Migration `015` creates unique indexes for active duplicate bookings and accepted-resource availability. If those indexes detect conflicting historical rows, migration stops and preserves all rows; review and resolve those conflicts manually before retrying.

PostgreSQL DDL used here is transactional. There are no automatic rollback scripts because schema rollback can lose production data. For an application rollback, deploy the prior application version and restore schema only through a reviewed, separately backed-up operational procedure. Take a managed PostgreSQL backup before production migrations.
