-- Plans, prices and the design charge become editable in the admin panel, and
-- logins are recorded. Safe to run more than once. Needs 007_design_requests.sql.

BEGIN;

ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;

-- Hidden plans and packages stay for old payments but cannot be bought.
ALTER TABLE plans         ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE plan_packages ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS app_settings (
    key    TEXT PRIMARY KEY,
    value  INTEGER NOT NULL
);

INSERT INTO app_settings (key, value) VALUES ('design_charge', 200)
ON CONFLICT (key) DO NOTHING;

COMMIT;
