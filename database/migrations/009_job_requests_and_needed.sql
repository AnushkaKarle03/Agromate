ALTER TABLE jobs ADD COLUMN IF NOT EXISTS needed_count INTEGER NOT NULL DEFAULT 1;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS people_needed INTEGER NOT NULL DEFAULT 1;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS target_role VARCHAR(20) NOT NULL DEFAULT 'labourer' CHECK (target_role IN ('labourer', 'owner'));
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS target_type VARCHAR(20) NOT NULL DEFAULT 'labour';

UPDATE jobs SET people_needed = needed_count WHERE people_needed = 1 AND needed_count > 1;
UPDATE jobs
SET target_type = CASE WHEN target_role = 'owner' THEN 'machine' ELSE 'labour' END
WHERE target_type = 'labour' AND target_role = 'owner';

CREATE TABLE IF NOT EXISTS job_requests (
    id SERIAL PRIMARY KEY,
    job_id INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    worker_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL DEFAULT 'requested'
      CHECK (status IN ('requested', 'accepted', 'declined', 'chosen', 'rejected_full')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (job_id, worker_id)
);
