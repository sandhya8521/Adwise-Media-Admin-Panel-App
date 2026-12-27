-- Adds the business-profile fields the Billing Details / Business Page
-- screens need (business name, billing address, GST number). Previously
-- these only existed as hardcoded dummy data in the Flutter app — there
-- was no column or endpoint backing them at all.

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS business_name TEXT,
    ADD COLUMN IF NOT EXISTS address       TEXT,
    ADD COLUMN IF NOT EXISTS gst_number    TEXT;
