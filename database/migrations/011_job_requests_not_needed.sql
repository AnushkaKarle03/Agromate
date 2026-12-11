ALTER TABLE job_requests DROP CONSTRAINT IF EXISTS job_requests_status_check;
ALTER TABLE job_requests ADD CONSTRAINT job_requests_status_check
  CHECK (status IN ('requested', 'accepted', 'declined', 'chosen', 'rejected_full', 'not_needed'));
