# Schema notes

`001_init_schema.sql` was reverse-engineered from the raw `pool.query()` calls
scattered across the codebase — no schema file or ORM model existed before
this. A few things were ambiguous or are worth double-checking against real
Facebook/Meta API responses once you're syncing live data:

1. **`meta_leads.campaign_id` / `meta_campaign_id` have no hard FK**, on
   purpose — the webhook-lead pipeline supports a `PENDING_CAMPAIGN_SYNC`
   state where a lead arrives before its campaign has been synced. A hard FK
   would make those inserts fail.

2. **`meta_campaigns` has two id-like columns**: `id` (serial) and
   `campaign_id` (UUID, auto-generated via `gen_random_uuid()` since no
   insert ever sets it explicitly). `lead_activity.campaign_id` references
   `meta_campaigns.id` (integer) while `meta_leads.campaign_id` is the UUID —
   these are different tables, so no conflict, but worth a sanity check
   against actual runtime data.

3. **`facebook_ad_accounts.account_status`** is typed `INTEGER` (Facebook's
   Graph API returns a numeric enum). Change to `TEXT` if your API version
   returns a string instead.

4. **`plans.platforms`, `plan_packages.platforms`/`features`** are typed
   `JSONB` — could also reasonably be `TEXT[]`. The backend never parses
   them, so either works; pick whichever the frontend expects.

5. **`company_forms.targeting_details`** is typed `TEXT`, not `JSONB` — the
   code inserts `req.body` fields directly without `JSON.stringify()`, which
   would error against a jsonb column unless the frontend already sends a
   string. Check this before switching it to JSONB.

6. **`orders.user_id_new`** is a literal, oddly-named column taken verbatim
   from `paymentController.js`. Kept as-is; rename later via a migration if
   wanted.

7. **`orders.razorpay_order_id` UNIQUE** was added as a reasonable
   assumption (the code does `UPDATE ... WHERE razorpay_order_id = $1`
   expecting one row) — not strictly enforced anywhere in the app code.

8. **`users.phone`** is NOT unique — `budgetAllocation/service.js` does a
   fuzzy last-10-digits match rather than an exact lookup, and nothing in
   the app enforces phone uniqueness.

9. Several `created_at`/`updated_at` columns (on `company_forms`,
   `payment_platform_allocations`, the three breakdown tables,
   `meta_webhook_logs`, `plans`, `plan_packages`) are not directly read by
   any query — added for consistency with the rest of the schema, safe to
   drop if you want a stricter 1:1 mirror of only what's used.

10. **`meta_campaign_insights.campaign_id`** (and the same column on the
    three breakdown tables) is always passed as `null` in every call site
    found (e.g. `SyncCampaignsJob.js` always passes `campaignId: null`) — in
    practice this column is unused today.

11. There is no generic `campaigns`/`leads` table — everything funnels
    through the Meta/Facebook integration (`meta_campaigns`, `meta_leads`).

Requires the `pgcrypto` extension for `gen_random_uuid()` (included at the
top of the migration) — needs a privileged/superuser role to create.
