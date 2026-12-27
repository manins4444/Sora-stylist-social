-- Backwards-compatible media metadata for photo and video captures.
-- Existing rows stay photos. New kinds (before_poster, after_poster, reel) reuse this table.
ALTER TABLE "MediaAsset" ADD COLUMN "mediaType" TEXT NOT NULL DEFAULT 'image';
ALTER TABLE "MediaAsset" ADD COLUMN "durationMs" INTEGER;
