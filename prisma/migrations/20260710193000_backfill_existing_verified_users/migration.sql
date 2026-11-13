-- Backfill accounts created before email verification was enforced.
-- New accounts still start with email_verified = false and must verify their email.
UPDATE "users"
SET "email_verified" = true
WHERE "email_verified" = false;
