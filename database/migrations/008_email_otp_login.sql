-- Email OTP login for customers.
-- users.email already exists from 004_consolidation.sql. This migration makes it
-- unique (case-insensitive by the table collation) and lets email-only customers
-- have no phone number. otp_challenges.phone becomes a general target key so the
-- same table and hashing rules can store a phone number or an email address.
UPDATE users SET email = LOWER(TRIM(email)) WHERE email IS NOT NULL AND email <> '';
UPDATE users SET email = NULL WHERE email IS NOT NULL AND email = '';
ALTER TABLE users MODIFY COLUMN phone VARCHAR(15) NULL;
ALTER TABLE users MODIFY COLUMN email VARCHAR(150) DEFAULT NULL;
ALTER TABLE users ADD UNIQUE KEY uq_users_email (email);
ALTER TABLE otp_challenges MODIFY COLUMN phone VARCHAR(150) NOT NULL;
