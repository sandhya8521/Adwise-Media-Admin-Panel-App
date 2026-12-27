-- Design template catalog (Designs tab). Previously 4 hardcoded cards in
-- the Flutter app with no backend at all — this persists them as real
-- rows so the "View All (N)" count is honest and new templates can be
-- added without a client release.

CREATE TABLE IF NOT EXISTS design_templates (
    id             SERIAL PRIMARY KEY,
    template_key   TEXT UNIQUE NOT NULL,
    title          TEXT NOT NULL,
    image_path     TEXT NOT NULL,
    rating         NUMERIC(2,1) DEFAULT 0,
    review_count   INTEGER DEFAULT 0,
    badge_text     TEXT DEFAULT '',
    platforms      JSONB DEFAULT '[]'::jsonb,
    business_category TEXT DEFAULT 'Automobile',
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO design_templates (template_key, title, image_path, rating, review_count, badge_text, platforms, business_category)
VALUES
  ('festive_lead_gen_poster', 'Festive Lead Generation Poster', 'assets/DesignPageImage1.png', 4.9, 124, 'HOT 🔥', '["insta","fb"]'::jsonb, 'Automobile'),
  ('service_booking_campaign', 'Service Booking Campaign', 'assets/DesignPageImage2.png', 4.8, 98, 'Story / WhatsApp', '["wa"]'::jsonb, 'Automobile'),
  ('test_drive_lead_campaign', 'Test Drive Lead Campaign', 'assets/DesignPageImage3.png', 4.7, 76, 'Facebook Lead Ad', '["fb"]'::jsonb, 'Automobile'),
  ('auto_detailing_care_banner', 'Auto Detailing & Care Banner', 'assets/DesignPageImage4.png', 4.9, 110, 'PREMIUM', '["insta","fb"]'::jsonb, 'Automobile')
ON CONFLICT (template_key) DO NOTHING;
