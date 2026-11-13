ALTER TABLE "messages"
ADD COLUMN "client_message_id" UUID;

UPDATE "messages"
SET "client_message_id" = gen_random_uuid()
WHERE "client_message_id" IS NULL;

ALTER TABLE "messages"
ALTER COLUMN "client_message_id" SET NOT NULL;

CREATE UNIQUE INDEX "messages_sender_id_client_message_id_key"
ON "messages"("sender_id", "client_message_id");
