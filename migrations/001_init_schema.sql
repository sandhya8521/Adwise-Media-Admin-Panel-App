-- ============================================================
-- AdWise Media backend — reverse-engineered schema
-- Generated from raw pool.query() calls (no ORM models existed,
-- no schema file previously checked into the repo).
--
-- See migrations/NOTES.md for ambiguities/assumptions made while
-- reconstructing this from application code.
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto; -- for gen_random_uuid()

-- ================= 1. USERS =================
CREATE TABLE users (
    id              SERIAL PRIMARY KEY,
    firebase_uid    TEXT UNIQUE NOT NULL,
    phone           TEXT,
    name            TEXT,
    email           TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ================= 2. PLANS =================
CREATE TABLE plans (
    plan_key              TEXT PRIMARY KEY,
    title                 TEXT NOT NULL,
    description           TEXT,
    packages_description  TEXT,
    price                 NUMERIC(12,2),
    currency              TEXT DEFAULT 'INR',
    type                  TEXT,
    popular               BOOLEAN DEFAULT false,
    platforms             JSONB,
    highlight             TEXT,
    button_text           TEXT,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ================= 3. PLAN_PACKAGES =================
CREATE TABLE plan_packages (
    package_key     TEXT PRIMARY KEY,
    plan_key        TEXT REFERENCES plans(plan_key) ON DELETE CASCADE,
    title           TEXT,
    image           TEXT,
    views           TEXT,
    metric_label    TEXT,
    metric_value    TEXT,
    price           NUMERIC(12,2),
    currency        TEXT DEFAULT 'INR',
    type            TEXT,
    platforms       JSONB,
    button_color    TEXT,
    features        JSONB,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ================= 4. FACEBOOK_ACCOUNTS =================
CREATE TABLE facebook_accounts (
    id                      SERIAL PRIMARY KEY,
    user_id                 INTEGER REFERENCES users(id) ON DELETE CASCADE,
    facebook_user_id        TEXT UNIQUE NOT NULL,
    facebook_name           TEXT,
    user_access_token       TEXT,
    facebook_ad_account_id  TEXT,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ================= 5. FACEBOOK_AD_ACCOUNTS =================
CREATE TABLE facebook_ad_accounts (
    id                SERIAL PRIMARY KEY,
    fb_account_id     INTEGER REFERENCES facebook_accounts(id) ON DELETE CASCADE,
    ad_account_id     TEXT UNIQUE NOT NULL,
    ad_account_name   TEXT,
    account_status    INTEGER,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ================= 6. FACEBOOK_PAGES =================
CREATE TABLE facebook_pages (
    id                   SERIAL PRIMARY KEY,
    fb_account_id        INTEGER REFERENCES facebook_accounts(id) ON DELETE CASCADE,
    page_id              TEXT UNIQUE NOT NULL,
    page_name            TEXT,
    page_access_token    TEXT,
    is_active            BOOLEAN NOT NULL DEFAULT true,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ================= 7. PAYMENTS =================
CREATE TABLE payments (
    id                   SERIAL PRIMARY KEY,
    user_id              INTEGER REFERENCES users(id) ON DELETE CASCADE,
    plan_key             TEXT REFERENCES plans(plan_key),
    package_key          TEXT REFERENCES plan_packages(package_key),
    meta_campaign_id     TEXT,
    amount               NUMERIC(12,2) NOT NULL,
    currency             TEXT DEFAULT 'INR',
    status               TEXT NOT NULL DEFAULT 'created',
    razorpay_order_id    TEXT,
    razorpay_payment_id  TEXT UNIQUE,
    razorpay_signature   TEXT,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ================= 8. ORDERS =================
-- NOTE: user_id_new is a literal column name used as-is in paymentController.js.
CREATE TABLE orders (
    id                  SERIAL PRIMARY KEY,
    user_id_new         INTEGER REFERENCES users(id) ON DELETE CASCADE,
    razorpay_order_id   TEXT UNIQUE,
    plan_key            TEXT REFERENCES plans(plan_key),
    package_key         TEXT REFERENCES plan_packages(package_key),
    amount              NUMERIC(12,2),
    status              TEXT NOT NULL DEFAULT 'created',
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ================= 9. COMPANY_FORMS =================
CREATE TABLE company_forms (
    id                   SERIAL PRIMARY KEY,
    payment_id           INTEGER REFERENCES payments(id) ON DELETE CASCADE,
    contact_number       TEXT,
    gender               TEXT,
    min_age              INTEGER,
    max_age              INTEGER,
    target_area          TEXT,
    targeting_details    TEXT,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ================= 10. PAYMENT_PLATFORM_ALLOCATIONS =================
CREATE TABLE payment_platform_allocations (
    id                 SERIAL PRIMARY KEY,
    user_id            INTEGER REFERENCES users(id) ON DELETE CASCADE,
    payment_id         INTEGER REFERENCES payments(id) ON DELETE CASCADE,
    meta_campaign_id   TEXT,
    platform           TEXT NOT NULL,
    allocated_amount   NUMERIC(12,2) NOT NULL,
    remarks            TEXT,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ================= 11. META_CAMPAIGNS =================
CREATE TABLE meta_campaigns (
    id                  SERIAL PRIMARY KEY,
    campaign_id         UUID NOT NULL DEFAULT gen_random_uuid() UNIQUE,
    user_id             INTEGER REFERENCES users(id) ON DELETE SET NULL,
    owner_user_id       INTEGER REFERENCES users(id) ON DELETE SET NULL,
    meta_campaign_id    TEXT UNIQUE NOT NULL,
    ad_account_id       TEXT REFERENCES facebook_ad_accounts(ad_account_id),
    campaign_name       TEXT,
    objective           TEXT,
    status              TEXT,
    effective_status    TEXT,
    buying_type         TEXT,
    start_time          TIMESTAMPTZ,
    stop_time           TIMESTAMPTZ,
    created_time        TIMESTAMPTZ,
    updated_time        TIMESTAMPTZ,
    page_id             TEXT REFERENCES facebook_pages(page_id),
    page_name           TEXT,
    raw_data            JSONB,
    synced_at           TIMESTAMPTZ
);

-- ================= 12. META_CAMPAIGN_INSIGHTS =================
CREATE TABLE meta_campaign_insights (
    id                 SERIAL PRIMARY KEY,
    user_id            INTEGER REFERENCES users(id) ON DELETE SET NULL,
    campaign_id        INTEGER REFERENCES meta_campaigns(id) ON DELETE SET NULL,
    meta_campaign_id   TEXT REFERENCES meta_campaigns(meta_campaign_id) ON DELETE CASCADE,
    report_date        DATE NOT NULL,
    impressions        BIGINT DEFAULT 0,
    reach              BIGINT DEFAULT 0,
    clicks             BIGINT DEFAULT 0,
    leads              INTEGER DEFAULT 0,
    spend              NUMERIC(12,2) DEFAULT 0,
    cpc                NUMERIC(10,4) DEFAULT 0,
    ctr                NUMERIC(10,4) DEFAULT 0,
    frequency          NUMERIC(10,4) DEFAULT 0,
    conversions        INTEGER DEFAULT 0,
    raw_data           JSONB,
    fetched_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (meta_campaign_id, report_date)
);

-- ================= 13. META_AUDIENCE_BREAKDOWNS =================
CREATE TABLE meta_audience_breakdowns (
    id                 SERIAL PRIMARY KEY,
    user_id            INTEGER REFERENCES users(id) ON DELETE SET NULL,
    campaign_id        INTEGER REFERENCES meta_campaigns(id) ON DELETE SET NULL,
    meta_campaign_id   TEXT REFERENCES meta_campaigns(meta_campaign_id) ON DELETE CASCADE,
    report_date        DATE NOT NULL,
    age_range          TEXT,
    gender             TEXT,
    impressions        BIGINT DEFAULT 0,
    clicks             BIGINT DEFAULT 0,
    reach              BIGINT DEFAULT 0,
    spend              NUMERIC(12,2) DEFAULT 0,
    raw_data           JSONB,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ================= 14. META_REGION_BREAKDOWNS =================
CREATE TABLE meta_region_breakdowns (
    id                 SERIAL PRIMARY KEY,
    user_id            INTEGER REFERENCES users(id) ON DELETE SET NULL,
    campaign_id        INTEGER REFERENCES meta_campaigns(id) ON DELETE SET NULL,
    meta_campaign_id   TEXT REFERENCES meta_campaigns(meta_campaign_id) ON DELETE CASCADE,
    report_date        DATE NOT NULL,
    region             TEXT,
    impressions        BIGINT DEFAULT 0,
    clicks             BIGINT DEFAULT 0,
    reach              BIGINT DEFAULT 0,
    spend              NUMERIC(12,2) DEFAULT 0,
    raw_data           JSONB,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ================= 15. META_PLATFORM_BREAKDOWNS =================
CREATE TABLE meta_platform_breakdowns (
    id                 SERIAL PRIMARY KEY,
    user_id            INTEGER REFERENCES users(id) ON DELETE SET NULL,
    campaign_id        INTEGER REFERENCES meta_campaigns(id) ON DELETE SET NULL,
    meta_campaign_id   TEXT REFERENCES meta_campaigns(meta_campaign_id) ON DELETE CASCADE,
    report_date        DATE NOT NULL,
    platform           TEXT,
    impressions        BIGINT DEFAULT 0,
    clicks             BIGINT DEFAULT 0,
    reach              BIGINT DEFAULT 0,
    spend              NUMERIC(12,2) DEFAULT 0,
    raw_data           JSONB,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ================= 16. META_WEBHOOK_LOGS =================
CREATE TABLE meta_webhook_logs (
    id                     SERIAL PRIMARY KEY,
    event_id               TEXT UNIQUE NOT NULL,
    event_type             TEXT,
    source_page_id         TEXT,
    payload                JSONB,
    user_id                INTEGER REFERENCES users(id) ON DELETE SET NULL,
    processed              BOOLEAN NOT NULL DEFAULT false,
    processed_at           TIMESTAMPTZ,
    processing_attempts    INTEGER NOT NULL DEFAULT 0,
    error_message          TEXT,
    created_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ================= 17. META_LEADS =================
-- campaign_id / meta_campaign_id are deliberately left WITHOUT a hard FK —
-- the webhook-lead pipeline supports a "PENDING_CAMPAIGN_SYNC" state where a
-- lead arrives before its campaign has ever been synced.
CREATE TABLE meta_leads (
    id                             SERIAL PRIMARY KEY,
    user_id                        INTEGER REFERENCES users(id) ON DELETE SET NULL,
    owner_user_id                  INTEGER REFERENCES users(id) ON DELETE SET NULL,
    campaign_id                    UUID,
    meta_campaign_id               TEXT,
    fb_lead_id                     TEXT UNIQUE NOT NULL,
    page_id                        TEXT REFERENCES facebook_pages(page_id) ON DELETE SET NULL,
    form_id                        TEXT,
    ad_id                          TEXT,
    adset_id                       TEXT,
    full_name                      TEXT,
    email                          TEXT,
    phone                          TEXT,
    city                           TEXT,
    state                          TEXT,
    country                        TEXT,
    zip_code                       TEXT,
    raw_data                       JSONB,
    campaign_resolution_status     TEXT NOT NULL DEFAULT 'PENDING_CAMPAIGN_SYNC',
    resolved_at                    TIMESTAMPTZ,
    repair_attempts                INTEGER NOT NULL DEFAULT 0,
    created_time                   TIMESTAMPTZ,
    synced_at                      TIMESTAMPTZ,
    updated_at                     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ================= 18. LEAD_CRM =================
CREATE TABLE lead_crm (
    id                 SERIAL PRIMARY KEY,
    lead_id            INTEGER UNIQUE NOT NULL REFERENCES meta_leads(id) ON DELETE CASCADE,
    owner_user_id      INTEGER REFERENCES users(id) ON DELETE SET NULL,
    crm_status         TEXT NOT NULL DEFAULT 'Pending',
    last_action        TEXT,
    last_action_date   TIMESTAMPTZ,
    notes              TEXT DEFAULT '',
    updated_by         INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ================= 19. LEAD_ACTIVITY =================
CREATE TABLE lead_activity (
    id                 SERIAL PRIMARY KEY,
    lead_id            INTEGER NOT NULL REFERENCES meta_leads(id) ON DELETE CASCADE,
    campaign_id        INTEGER REFERENCES meta_campaigns(id) ON DELETE SET NULL,
    owner_user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    activity_type      TEXT NOT NULL,
    title              TEXT NOT NULL,
    description        TEXT,
    created_by         INTEGER NOT NULL REFERENCES users(id),
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ================= 20. DASHBOARD_RECENT_ACTIVITIES =================
CREATE TABLE dashboard_recent_activities (
    id                 SERIAL PRIMARY KEY,
    user_id            INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    actor_id           INTEGER REFERENCES users(id) ON DELETE SET NULL,
    actor_role         TEXT DEFAULT 'user',
    activity_type      TEXT NOT NULL,
    activity_category  TEXT NOT NULL,
    title              TEXT NOT NULL,
    subtitle           TEXT DEFAULT '',
    metadata           JSONB DEFAULT '{}'::jsonb,
    entity_id          TEXT,
    entity_type        TEXT,
    is_admin_action    BOOLEAN NOT NULL DEFAULT false,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ================= HELPFUL INDEXES =================
CREATE INDEX idx_meta_campaigns_owner_user   ON meta_campaigns(owner_user_id);
CREATE INDEX idx_meta_leads_meta_campaign_id ON meta_leads(meta_campaign_id);
CREATE INDEX idx_meta_leads_campaign_res     ON meta_leads(campaign_resolution_status);
CREATE INDEX idx_dashboard_activities_user   ON dashboard_recent_activities(user_id);
CREATE INDEX idx_payments_user_id            ON payments(user_id);
