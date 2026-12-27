-- Multiple businesses per account, each with its own pages, campaigns, leads
-- and payments.
--
-- business_id is nullable on purpose: NULL means "the account's default
-- business". Existing rows therefore stay with the original business without a
-- backfill, and code that does not know about businesses keeps working.
-- Campaigns and leads have no column of their own: they follow their Facebook
-- Page. Safe to run more than once.

BEGIN;

ALTER TABLE users ADD COLUMN IF NOT EXISTS business_category TEXT;

CREATE TABLE IF NOT EXISTS businesses (
    id          SERIAL PRIMARY KEY,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name        TEXT,
    category    TEXT,
    phone       TEXT,
    address     TEXT,
    gst_number  TEXT,
    is_default  BOOLEAN NOT NULL DEFAULT false,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_businesses_default
    ON businesses(user_id) WHERE is_default;
CREATE UNIQUE INDEX IF NOT EXISTS uq_businesses_user_name
    ON businesses(user_id, LOWER(name));

INSERT INTO businesses (user_id, name, category, phone, address, gst_number, is_default)
SELECT id, business_name, business_category, phone, address, gst_number, true
FROM users
ON CONFLICT DO NOTHING;

ALTER TABLE facebook_pages
    ADD COLUMN IF NOT EXISTS business_id INTEGER REFERENCES businesses(id) ON DELETE SET NULL;
ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS business_id INTEGER REFERENCES businesses(id) ON DELETE SET NULL;
ALTER TABLE payments
    ADD COLUMN IF NOT EXISTS business_id INTEGER REFERENCES businesses(id) ON DELETE SET NULL;
ALTER TABLE dashboard_recent_activities
    ADD COLUMN IF NOT EXISTS business_id INTEGER REFERENCES businesses(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_facebook_pages_business ON facebook_pages(business_id);
CREATE INDEX IF NOT EXISTS idx_payments_business       ON payments(business_id);

COMMIT;
