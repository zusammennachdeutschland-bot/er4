-- D1 schema for the new clean backend. Apply to a NEW database only;
-- never to a database backing a live worker.
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  salt TEXT NOT NULL,
  hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS records (
  owner_id TEXT NOT NULL,
  collection TEXT NOT NULL,
  id TEXT NOT NULL,
  student_id TEXT,
  data TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (owner_id, collection, id)
);
CREATE INDEX IF NOT EXISTS records_sync_idx ON records (owner_id, updated_at);
CREATE INDEX IF NOT EXISTS records_student_idx ON records (owner_id, collection, student_id);

CREATE TABLE IF NOT EXISTS portal_codes (
  code_hash TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (owner_id, student_id)
);
CREATE INDEX IF NOT EXISTS portal_codes_hash_idx ON portal_codes (code_hash);
