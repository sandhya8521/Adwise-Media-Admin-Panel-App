-- Facebook logins started from the mobile app. The app cannot share cookies
-- with the browser, so the login is kept here for a few minutes. Only hashes
-- are stored; the Facebook token is encrypted with a key derived from the
-- login code. Safe to run more than once.

CREATE TABLE IF NOT EXISTS facebook_app_logins (
    state_hash       TEXT PRIMARY KEY,
    user_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    verifier_hash    TEXT NOT NULL,
    login_code_hash  TEXT UNIQUE,
    sealed_token     TEXT,
    used             BOOLEAN NOT NULL DEFAULT false,
    expires_at       TIMESTAMPTZ NOT NULL
);
