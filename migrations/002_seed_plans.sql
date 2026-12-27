-- Seed data for the Plans catalog (plans + plan_packages).
-- Mirrors the pricing/copy that was previously hardcoded in the Flutter app
-- (lib/page/plans_page.dart, lib/components/Plans/WhatsappLeadPlans/*), now
-- persisted so the app can fetch it from GET /api/plans and
-- GET /api/plans/:plan_key/packages instead of being baked into the UI.
--
-- `plan_packages.features` is a free-form JSONB bag for fields the schema
-- has no dedicated column for (original_price, discount_text, badge,
-- savings_banner_text, is_recommended, is_custom, estimated_leads,
-- estimated_views) — the Flutter service layer flattens it back into the
-- shape PlanModel.fromJson expects.

INSERT INTO plans (plan_key, title, description, packages_description, price, currency, type, popular, platforms, highlight, button_text)
VALUES
  (
    'whatsapp_leads',
    'Get WhatsApp Leads',
    'Directly engage with potential customers over WhatsApp',
    'Choose a duration to start generating WhatsApp leads for your business.',
    4000,
    'INR',
    'whatsapp_leads',
    false,
    '["facebook","instagram","whatsapp"]'::jsonb,
    'WhatsApp Messages: 170 - 200',
    'View Packages'
  ),
  (
    'new_leads',
    'Get New Leads',
    'Ideal for capturing new leads through tailored ads',
    'Choose a duration to start generating new leads for your business.',
    4000,
    'INR',
    'new_leads',
    true,
    '["facebook","instagram"]'::jsonb,
    'Text Leads: 135 - 170',
    'View All Packages'
  )
ON CONFLICT (plan_key) DO NOTHING;

INSERT INTO plan_packages (package_key, plan_key, title, price, currency, type, platforms, features)
VALUES
  -- ===================== WhatsApp Leads tiers =====================
  (
    'whatsapp_leads_10d', 'whatsapp_leads', '10 Days', 4000, 'INR', 'duration',
    '["facebook","instagram","whatsapp"]'::jsonb,
    '{"estimated_leads": "76–96", "estimated_views": "40K"}'::jsonb
  ),
  (
    'whatsapp_leads_20d', 'whatsapp_leads', '20 Days', 7000, 'INR', 'duration',
    '["facebook","instagram","whatsapp"]'::jsonb,
    '{"estimated_leads": "140–180", "estimated_views": "70K", "badge": "Recommended", "is_recommended": true}'::jsonb
  ),
  (
    'whatsapp_leads_30d', 'whatsapp_leads', '30 Days', 11000, 'INR', 'duration',
    '["facebook","instagram","whatsapp"]'::jsonb,
    '{"estimated_leads": "230–279", "estimated_views": "1L+"}'::jsonb
  ),
  (
    'whatsapp_leads_3m', 'whatsapp_leads', '3 Months', 25000, 'INR', 'duration',
    '["facebook","instagram","whatsapp"]'::jsonb,
    '{"original_price": 33000, "discount_text": "₹8,000 OFF", "savings_banner_text": "₹8,000 Saved! Get 3 months growth at just ₹25,000!", "estimated_leads": "570–696", "estimated_views": "3.89L+"}'::jsonb
  ),
  (
    'whatsapp_leads_6m', 'whatsapp_leads', '6 Months', 50000, 'INR', 'duration',
    '["facebook","instagram","whatsapp"]'::jsonb,
    '{"original_price": 66000, "discount_text": "₹16,000 OFF", "savings_banner_text": "₹16,000 Saved! Premium 6-month growth at ₹50,000!", "estimated_leads": "999–1120", "estimated_views": "7.8L+"}'::jsonb
  ),
  (
    'whatsapp_leads_custom', 'whatsapp_leads', 'Custom', 30000, 'INR', 'custom',
    '["facebook","instagram","whatsapp"]'::jsonb,
    '{"is_custom": true}'::jsonb
  ),

  -- ===================== New Leads tiers =====================
  (
    'new_leads_10d', 'new_leads', '10 Days', 4000, 'INR', 'duration',
    '["facebook","instagram"]'::jsonb,
    '{"estimated_leads": "67–88", "estimated_views": "40K"}'::jsonb
  ),
  (
    'new_leads_20d', 'new_leads', '20 Days', 7000, 'INR', 'duration',
    '["facebook","instagram"]'::jsonb,
    '{"estimated_leads": "120–150", "estimated_views": "70K", "badge": "Recommended", "is_recommended": true}'::jsonb
  ),
  (
    'new_leads_30d', 'new_leads', '30 Days', 11000, 'INR', 'duration',
    '["facebook","instagram"]'::jsonb,
    '{"estimated_leads": "200–240", "estimated_views": "1L+"}'::jsonb
  ),
  (
    'new_leads_3m', 'new_leads', '3 Months', 25000, 'INR', 'duration',
    '["facebook","instagram"]'::jsonb,
    '{"original_price": 33000, "discount_text": "₹8,000 OFF", "savings_banner_text": "₹8,000 Saved! Get 3 months growth at just ₹25,000!", "estimated_leads": "500–660", "estimated_views": "3.89L+"}'::jsonb
  ),
  (
    'new_leads_6m', 'new_leads', '6 Months', 50000, 'INR', 'duration',
    '["facebook","instagram"]'::jsonb,
    '{"original_price": 66000, "discount_text": "₹16,000 OFF", "savings_banner_text": "₹16,000 Saved! Premium 6-month growth at ₹50,000!", "estimated_leads": "950–1110", "estimated_views": "7.8L+"}'::jsonb
  ),
  (
    'new_leads_custom', 'new_leads', 'Custom', 30000, 'INR', 'custom',
    '["facebook","instagram"]'::jsonb,
    '{"is_custom": true}'::jsonb
  )
ON CONFLICT (package_key) DO NOTHING;
