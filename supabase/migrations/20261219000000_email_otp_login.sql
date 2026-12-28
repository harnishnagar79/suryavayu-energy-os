-- Email OTP login for customers.
-- users.email exists from the initial schema. This migration makes it unique
-- without regard to case and lets email-only customers have no phone number.
-- otp_challenges.phone becomes a general target key for a phone or an email.
SET search_path TO suryavayu, pg_catalog;

UPDATE users SET email = LOWER(TRIM(email)) WHERE email IS NOT NULL AND email <> '';
UPDATE users SET email = NULL WHERE email IS NOT NULL AND email = '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS email VARCHAR(150) DEFAULT NULL;
ALTER TABLE users ALTER COLUMN phone DROP NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_email ON users (LOWER(email));
ALTER TABLE otp_challenges ALTER COLUMN phone TYPE VARCHAR(150);
