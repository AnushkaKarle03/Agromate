ALTER TABLE jobs ADD COLUMN IF NOT EXISTS needed_count INTEGER NOT NULL DEFAULT 1;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS target_role VARCHAR(20) NOT NULL DEFAULT 'labourer' CHECK (target_role IN ('labourer', 'owner'));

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
