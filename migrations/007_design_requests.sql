-- What the customer wants for the ad image of a custom plan: either a brief for
-- our designers or their own finished image. Saved before payment and joined to
-- it through the Razorpay order. Images live in the database so they need no
-- extra storage service. Safe to run more than once. Needs 005_businesses.sql.

BEGIN;

CREATE TABLE IF NOT EXISTS design_requests (
    id                 SERIAL PRIMARY KEY,
    user_id            INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    business_id        INTEGER REFERENCES businesses(id) ON DELETE SET NULL,
    made_by            TEXT NOT NULL CHECK (made_by IN ('designer', 'customer')),
    headline           TEXT,
    language           TEXT,
    phone              TEXT,
    sample             TEXT,
    notes              TEXT,
    razorpay_order_id  TEXT UNIQUE,
    design_charge      INTEGER NOT NULL DEFAULT 0, -- part of the order amount
    done_at            TIMESTAMPTZ,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_design_requests_user ON design_requests(user_id);

CREATE TABLE IF NOT EXISTS design_request_files (
    id           SERIAL PRIMARY KEY,
    request_id   INTEGER NOT NULL REFERENCES design_requests(id) ON DELETE CASCADE,
    kind         TEXT NOT NULL CHECK (kind IN ('logo', 'photo', 'ad')),
    mime         TEXT NOT NULL,
    data         BYTEA NOT NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_design_request_files_request
    ON design_request_files(request_id);

COMMIT;
