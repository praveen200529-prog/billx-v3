-- Migration 0003: Durable DSR Photo Metadata, Archival Thumbnails, GPS, BOQ Linkage & Measurement Photo Evidence

DO $$ BEGIN
  CREATE TYPE "PhotoCategory" AS ENUM (
    'GENERAL',
    'EXCAVATION',
    'FOUNDATION',
    'REINFORCEMENT',
    'CONCRETING',
    'MASONRY',
    'FINISHING',
    'ROADWORK',
    'QUALITY_CHECK',
    'SAFETY',
    'ISSUE_DELAY'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "MediaAttachment" ADD COLUMN IF NOT EXISTS "boqItemId" TEXT;
ALTER TABLE "MediaAttachment" ADD COLUMN IF NOT EXISTS "thumbnailPath" VARCHAR(500);
ALTER TABLE "MediaAttachment" ADD COLUMN IF NOT EXISTS "checksumSha256" VARCHAR(64);
ALTER TABLE "MediaAttachment" ADD COLUMN IF NOT EXISTS "width" INTEGER;
ALTER TABLE "MediaAttachment" ADD COLUMN IF NOT EXISTS "height" INTEGER;
ALTER TABLE "MediaAttachment" ADD COLUMN IF NOT EXISTS "caption" VARCHAR(500);
ALTER TABLE "MediaAttachment" ADD COLUMN IF NOT EXISTS "category" "PhotoCategory" NOT NULL DEFAULT 'GENERAL';
ALTER TABLE "MediaAttachment" ADD COLUMN IF NOT EXISTS "gpsLat" DECIMAL(10,7);
ALTER TABLE "MediaAttachment" ADD COLUMN IF NOT EXISTS "gpsLng" DECIMAL(10,7);
ALTER TABLE "MediaAttachment" ADD COLUMN IF NOT EXISTS "gpsAccuracy" DECIMAL(8,2);
ALTER TABLE "MediaAttachment" ADD COLUMN IF NOT EXISTS "capturedAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "MediaAttachment_projectId_attachmentType_createdAt_idx"
  ON "MediaAttachment"("projectId", "attachmentType", "createdAt");
CREATE INDEX IF NOT EXISTS "MediaAttachment_projectId_boqItemId_idx"
  ON "MediaAttachment"("projectId", "boqItemId");

ALTER TABLE "MediaAttachment" DROP CONSTRAINT IF EXISTS "MediaAttachment_boqItemId_fkey";
ALTER TABLE "MediaAttachment" ADD CONSTRAINT "MediaAttachment_boqItemId_fkey"
  FOREIGN KEY ("boqItemId") REFERENCES "BoqItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "MediaAttachment" DROP CONSTRAINT IF EXISTS "MediaAttachment_createdById_fkey";
ALTER TABLE "MediaAttachment" ADD CONSTRAINT "MediaAttachment_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "MeasurementPhotoEvidence" (
  "id" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "measurementId" TEXT NOT NULL,
  "attachmentId" TEXT NOT NULL,
  "annotation" VARCHAR(500),
  "attachedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MeasurementPhotoEvidence_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "MeasurementPhotoEvidence_measurementId_attachmentId_key"
  ON "MeasurementPhotoEvidence"("measurementId", "attachmentId");
CREATE INDEX IF NOT EXISTS "MeasurementPhotoEvidence_projectId_measurementId_idx"
  ON "MeasurementPhotoEvidence"("projectId", "measurementId");
CREATE INDEX IF NOT EXISTS "MeasurementPhotoEvidence_projectId_attachmentId_idx"
  ON "MeasurementPhotoEvidence"("projectId", "attachmentId");

ALTER TABLE "MeasurementPhotoEvidence" DROP CONSTRAINT IF EXISTS "MeasurementPhotoEvidence_projectId_fkey";
ALTER TABLE "MeasurementPhotoEvidence" ADD CONSTRAINT "MeasurementPhotoEvidence_projectId_fkey"
  FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "MeasurementPhotoEvidence" DROP CONSTRAINT IF EXISTS "MeasurementPhotoEvidence_measurementId_fkey";
ALTER TABLE "MeasurementPhotoEvidence" ADD CONSTRAINT "MeasurementPhotoEvidence_measurementId_fkey"
  FOREIGN KEY ("measurementId") REFERENCES "MeasurementEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "MeasurementPhotoEvidence" DROP CONSTRAINT IF EXISTS "MeasurementPhotoEvidence_attachmentId_fkey";
ALTER TABLE "MeasurementPhotoEvidence" ADD CONSTRAINT "MeasurementPhotoEvidence_attachmentId_fkey"
  FOREIGN KEY ("attachmentId") REFERENCES "MediaAttachment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "MeasurementPhotoEvidence" DROP CONSTRAINT IF EXISTS "MeasurementPhotoEvidence_attachedById_fkey";
ALTER TABLE "MeasurementPhotoEvidence" ADD CONSTRAINT "MeasurementPhotoEvidence_attachedById_fkey"
  FOREIGN KEY ("attachedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
