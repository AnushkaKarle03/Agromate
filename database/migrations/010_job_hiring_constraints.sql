DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'jobs_people_needed_positive'
      AND conrelid = 'jobs'::regclass
  ) THEN
    ALTER TABLE jobs
      ADD CONSTRAINT jobs_people_needed_positive CHECK (people_needed > 0);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS job_requests_job_status_idx
  ON job_requests (job_id, status);

CREATE INDEX IF NOT EXISTS job_requests_worker_status_idx
  ON job_requests (worker_id, status);
