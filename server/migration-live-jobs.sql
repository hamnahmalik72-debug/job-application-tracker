-- Run once on the existing JobTrack PostgreSQL database. Idempotent; existing tables untouched.
BEGIN;
-- Serialize setup across multiple instances during deployment.
SELECT pg_advisory_xact_lock(618201531);
CREATE TABLE IF NOT EXISTS jobtrack_resumes (
  user_id TEXT PRIMARY KEY,
  filename TEXT NOT NULL,
  mime TEXT NOT NULL,
  content BYTEA NOT NULL CHECK (octet_length(content) BETWEEN 1 AND 2097152),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS jobtrack_saved_jobs (
  user_id TEXT NOT NULL,
  job_id TEXT NOT NULL,
  job JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id,job_id)
);
CREATE TABLE IF NOT EXISTS jobtrack_submissions (
  user_id TEXT NOT NULL,
  job_id TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('pending','submitted','uncertain')),
  application_id TEXT,
  PRIMARY KEY (user_id,job_id)
);
COMMIT;
