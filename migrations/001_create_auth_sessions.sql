CREATE TABLE auth_sessions (
  provider TEXT PRIMARY KEY NOT NULL,
  state_encrypted BLOB NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  last_checked_at TEXT,
  status TEXT NOT NULL DEFAULT 'unknown'
    CHECK (status IN ('unknown', 'active', 'expired'))
) STRICT;
