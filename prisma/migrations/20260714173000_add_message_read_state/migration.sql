-- AlterTable
ALTER TABLE "conversation_participants"
ADD COLUMN "last_read_at" TIMESTAMPTZ(3);
