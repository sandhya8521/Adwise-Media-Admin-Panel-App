-- ============================================================
-- Dev/testing seed data — NOT a schema migration.
-- Populates every existing user with a connected demo Facebook
-- page, 3 campaigns (active/paused/finished), 30 days of
-- insights + platform breakdown, audience/region breakdowns,
-- 5 leads with CRM state + activity history, one paid purchase,
-- and a recent-activity feed — so the already-wired screens
-- (Home, Leads, Campaigns, Plans/Billing, Payments) show
-- realistic data instead of empty states.
--
-- Safe to re-run: campaigns/leads/payments/pages upsert on their
-- unique keys. dashboard_recent_activities and lead_activity have
-- no unique key, so re-running adds duplicate activity rows
-- (harmless, just repeats history) — delete them first if you
-- want a clean re-seed.
-- ============================================================

DO $$
DECLARE
  u RECORD;
  fb_acc_id INT;
  new_lead_id INT;
  camp_rec RECORD;
  lead_rec RECORD;
  today DATE := CURRENT_DATE;
BEGIN
  FOR u IN SELECT id FROM users LOOP

    -- ========================================================
    -- 1. Facebook account + page (so Integrations shows "Connected")
    -- ========================================================
    INSERT INTO facebook_accounts (user_id, facebook_user_id, facebook_name, user_access_token, facebook_ad_account_id)
    VALUES (u.id, 'demo_fb_' || u.id, 'AdWise Demo Business', 'demo_access_token_' || u.id, 'demo_adacct_' || u.id)
    ON CONFLICT (facebook_user_id) DO UPDATE SET facebook_name = EXCLUDED.facebook_name
    RETURNING id INTO fb_acc_id;

    INSERT INTO facebook_pages (fb_account_id, page_id, page_name, page_access_token, is_active)
    VALUES (fb_acc_id, 'demo_page_' || u.id, 'AdWise Demo Page', 'demo_page_token_' || u.id, true)
    ON CONFLICT (page_id) DO UPDATE SET page_name = EXCLUDED.page_name, fb_account_id = EXCLUDED.fb_account_id, is_active = true;

    -- ========================================================
    -- 2. Campaigns — one active, one paused, one finished
    -- ========================================================
    FOR camp_rec IN SELECT * FROM (VALUES
      ('demo_camp_' || u.id || '_1', 'Diwali Sale - Car Offers',  'ACTIVE', (today - INTERVAL '10 days')::timestamptz, (today + INTERVAL '20 days')::timestamptz),
      ('demo_camp_' || u.id || '_2', 'Festive WhatsApp Leads',    'PAUSED', (today - INTERVAL '25 days')::timestamptz, (today + INTERVAL '5 days')::timestamptz),
      ('demo_camp_' || u.id || '_3', 'Summer Launch Promo',       'ACTIVE', (today - INTERVAL '60 days')::timestamptz, (today - INTERVAL '20 days')::timestamptz)
    ) AS t(meta_campaign_id, campaign_name, status, start_time, stop_time)
    LOOP
      INSERT INTO meta_campaigns (
        user_id, owner_user_id, meta_campaign_id, campaign_name, objective, status, effective_status,
        buying_type, start_time, stop_time, created_time, updated_time, page_id, page_name, synced_at
      ) VALUES (
        u.id, u.id, camp_rec.meta_campaign_id, camp_rec.campaign_name, 'LEAD_GENERATION', camp_rec.status, camp_rec.status,
        'AUCTION', camp_rec.start_time, camp_rec.stop_time, camp_rec.start_time, now(), 'demo_page_' || u.id, 'AdWise Demo Page', now()
      )
      ON CONFLICT (meta_campaign_id) DO UPDATE SET status = EXCLUDED.status, updated_time = now();

      -- Daily insights for the last 30 days
      INSERT INTO meta_campaign_insights (user_id, meta_campaign_id, report_date, impressions, reach, clicks, leads, spend, cpc, ctr, frequency, conversions)
      SELECT
        u.id,
        camp_rec.meta_campaign_id,
        d::date,
        (800 + (random() * 1200))::int,
        (600 + (random() * 900))::int,
        (20 + (random() * 60))::int,
        (1 + (random() * 6))::int,
        ROUND((150 + random() * 300)::numeric, 2),
        ROUND((2 + random() * 6)::numeric, 2),
        ROUND((1 + random() * 4)::numeric, 2),
        ROUND((1 + random() * 2)::numeric, 2),
        (1 + (random() * 5))::int
      FROM generate_series(today - INTERVAL '29 days', today, INTERVAL '1 day') AS d
      ON CONFLICT (meta_campaign_id, report_date) DO UPDATE SET impressions = EXCLUDED.impressions;

      -- Daily platform breakdown (facebook + instagram; no Google — this
      -- pipeline is Meta-only, so a 0 Google line on the chart is honest)
      INSERT INTO meta_platform_breakdowns (user_id, meta_campaign_id, report_date, platform, impressions, clicks, reach, spend)
      SELECT u.id, camp_rec.meta_campaign_id, d::date, 'facebook',
        (500 + (random() * 700))::int, (12 + (random() * 35))::int, (400 + (random() * 500))::int, ROUND((100 + random() * 180)::numeric, 2)
      FROM generate_series(today - INTERVAL '29 days', today, INTERVAL '1 day') AS d;

      INSERT INTO meta_platform_breakdowns (user_id, meta_campaign_id, report_date, platform, impressions, clicks, reach, spend)
      SELECT u.id, camp_rec.meta_campaign_id, d::date, 'instagram',
        (300 + (random() * 500))::int, (8 + (random() * 25))::int, (200 + (random() * 400))::int, ROUND((50 + random() * 120)::numeric, 2)
      FROM generate_series(today - INTERVAL '29 days', today, INTERVAL '1 day') AS d;

      -- Audience breakdown (age x gender)
      INSERT INTO meta_audience_breakdowns (user_id, meta_campaign_id, report_date, age_range, gender, impressions, clicks, reach, spend)
      SELECT u.id, camp_rec.meta_campaign_id, today, a.age_range, g.gender,
        (200 + (random() * 800))::int, (5 + (random() * 40))::int, (150 + (random() * 600))::int, ROUND((30 + random() * 150)::numeric, 2)
      FROM (VALUES ('18-24'), ('25-34'), ('35-44'), ('45-54'), ('55-64')) AS a(age_range)
      CROSS JOIN (VALUES ('male'), ('female')) AS g(gender);

      -- Region breakdown
      INSERT INTO meta_region_breakdowns (user_id, meta_campaign_id, report_date, region, impressions, clicks, reach, spend)
      SELECT u.id, camp_rec.meta_campaign_id, today, r.region,
        (300 + (random() * 1200))::int, (8 + (random() * 60))::int, (200 + (random() * 900))::int, ROUND((50 + random() * 250)::numeric, 2)
      FROM (VALUES ('Maharashtra'), ('Uttar Pradesh'), ('Gujarat'), ('Delhi'), ('Karnataka')) AS r(region);

    END LOOP;

    -- ========================================================
    -- 3. Leads (5 per user, attached to the first ACTIVE campaign)
    -- ========================================================
    FOR lead_rec IN SELECT * FROM (VALUES
      (1, 'Rahul Sharma',  'rahul.sharma@example.com',  '+9198' || ((u.id * 7 + 1) % 90 + 10)::text || '000001', 'Indore',  'Madhya Pradesh', 'Interested',     'Call Again', 'Customer wants pricing for bulk purchase.'),
      (2, 'Priya Verma',   'priya.verma@example.com',   '+9198' || ((u.id * 7 + 2) % 90 + 10)::text || '000002', 'Bhopal',  'Madhya Pradesh', 'Pending',        'Follow Up',  'Asked for EMI options.'),
      (3, 'Amit Singh',    'amit.singh@example.com',    '+9198' || ((u.id * 7 + 3) % 90 + 10)::text || '000003', 'Indore',  'Madhya Pradesh', 'Contacted',      'Call Again', 'Test drive scheduled for the weekend.'),
      (4, 'Neha Gupta',    'neha.gupta@example.com',    '+9198' || ((u.id * 7 + 4) % 90 + 10)::text || '000004', 'Ujjain',  'Madhya Pradesh', 'Not Connected',  'Call Again', ''),
      (5, 'Vikram Patel',  'vikram.patel@example.com',  '+9198' || ((u.id * 7 + 5) % 90 + 10)::text || '000005', 'Indore',  'Madhya Pradesh', 'Converted',      'Call Again', 'Purchased the premium package.')
    ) AS t(n, full_name, email, phone, city, state, crm_status, last_action, notes)
    LOOP
      INSERT INTO meta_leads (
        user_id, owner_user_id, meta_campaign_id, fb_lead_id, page_id, form_id,
        full_name, email, phone, city, state, country, raw_data,
        campaign_resolution_status, resolved_at, created_time, synced_at
      ) VALUES (
        u.id, u.id, 'demo_camp_' || u.id || '_1', 'demo_lead_' || u.id || '_' || lead_rec.n, 'demo_page_' || u.id, 'demo_form_' || u.id,
        lead_rec.full_name, lead_rec.email, lead_rec.phone, lead_rec.city, lead_rec.state, 'India',
        jsonb_build_object('field_data', jsonb_build_array(
          jsonb_build_object('name', 'ARE YOU ALREADY RUNNING ADS?', 'values', jsonb_build_array('yes')),
          jsonb_build_object('name', 'STATE', 'values', jsonb_build_array(lead_rec.state))
        )),
        'RESOLVED', now(), now() - (lead_rec.n::text || ' days')::interval, now()
      )
      ON CONFLICT (fb_lead_id) DO UPDATE SET full_name = EXCLUDED.full_name
      RETURNING id INTO new_lead_id;

      INSERT INTO lead_crm (lead_id, owner_user_id, crm_status, last_action, last_action_date, notes, updated_by)
      VALUES (new_lead_id, u.id, lead_rec.crm_status, lead_rec.last_action, now() - (lead_rec.n::text || ' hours')::interval, lead_rec.notes, u.id)
      ON CONFLICT (lead_id) DO UPDATE SET crm_status = EXCLUDED.crm_status, notes = EXCLUDED.notes;

      INSERT INTO lead_activity (lead_id, owner_user_id, activity_type, title, description, created_by, created_at)
      VALUES
        (new_lead_id, u.id, 'LEADS', 'Lead captured via Meta Ads', 'Captured from Diwali Sale - Car Offers', u.id, now() - (lead_rec.n::text || ' days')::interval),
        (new_lead_id, u.id, 'STATUS_CHANGED', 'Status updated to ' || lead_rec.crm_status, lead_rec.crm_status, u.id, now() - (lead_rec.n::text || ' hours')::interval);

    END LOOP;

    -- ========================================================
    -- 4. One paid purchase (feeds Billing/Payments/dashboard spend)
    -- ========================================================
    INSERT INTO payments (user_id, plan_key, package_key, amount, currency, status, razorpay_order_id, razorpay_payment_id, razorpay_signature, created_at)
    VALUES (u.id, 'new_leads', 'new_leads_20d', 7000, 'INR', 'paid', 'demo_order_' || u.id, 'demo_pay_' || u.id, 'demo_sig_' || u.id, now() - INTERVAL '5 days')
    ON CONFLICT (razorpay_payment_id) DO NOTHING;

    -- ========================================================
    -- 5. Recent activity feed (Home screen)
    -- ========================================================
    INSERT INTO dashboard_recent_activities (user_id, activity_type, activity_category, title, subtitle, created_at)
    VALUES
      (u.id, 'PAYMENT', 'billing', 'Payment received', 'New Leads - 20 Days package (₹7,000)', now() - INTERVAL '5 days'),
      (u.id, 'LEADS', 'leads', 'New lead captured', 'Rahul Sharma via Diwali Sale - Car Offers', now() - INTERVAL '1 days'),
      (u.id, 'STATUS_CHANGED', 'leads', 'Lead marked Converted', 'Vikram Patel', now() - INTERVAL '2 hours'),
      (u.id, 'APPROVAL', 'campaign', 'Campaign approved', 'Diwali Sale - Car Offers is now live', now() - INTERVAL '10 days');

  END LOOP;
END $$;
