/*
  Warnings:

  - You are about to drop the column `processingImageStatus` on the `Video` table. All the data in the column will be lost.

*/
-- DropIndex
DROP INDEX "Video_processingImageStatus_idx";

-- AlterTable
ALTER TABLE "Video" DROP COLUMN "processingImageStatus",
ADD COLUMN     "processingStatus" TEXT NOT NULL DEFAULT 'pending';

-- CreateIndex
CREATE INDEX "Video_processingStatus_idx" ON "Video"("processingStatus");
