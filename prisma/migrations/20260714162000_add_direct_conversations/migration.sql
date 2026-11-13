-- CreateEnum
CREATE TYPE "ConversationType" AS ENUM ('DIRECT', 'GROUP');

-- AlterTable
ALTER TABLE "conversations"
ADD COLUMN "type" "ConversationType" NOT NULL DEFAULT 'GROUP',
ADD COLUMN "direct_key" VARCHAR(73);

-- CreateIndex
CREATE UNIQUE INDEX "conversations_direct_key_key" ON "conversations"("direct_key");
