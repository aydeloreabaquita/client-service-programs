CREATE TABLE IF NOT EXISTS portal_sessions (token_hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL, credential_tag TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS portal_login_attempts (bucket TEXT PRIMARY KEY, n INTEGER NOT NULL, expires_at INTEGER NOT NULL);
