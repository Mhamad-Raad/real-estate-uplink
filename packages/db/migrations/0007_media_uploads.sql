CREATE TYPE "public"."media_failure" AS ENUM('type_not_allowed', 'upload_incomplete', 'image_unreadable', 'image_too_large', 'not_panorama', 'panorama_too_small', 'processing_failed');--> statement-breakpoint
ALTER TABLE "media" ADD COLUMN "content_type" text;--> statement-breakpoint
ALTER TABLE "media" ADD COLUMN "upload_id" text;--> statement-breakpoint
ALTER TABLE "media" ADD COLUMN "failure" "media_failure";--> statement-breakpoint
ALTER TABLE "media" ADD COLUMN "tiles" jsonb;--> statement-breakpoint
ALTER TABLE "media" ADD COLUMN "document_key" text;--> statement-breakpoint
CREATE INDEX "media_uploading_idx" ON "media" USING btree ("created_at") WHERE status = 'uploading';--> statement-breakpoint
ALTER TABLE "media" ADD CONSTRAINT "media_failure_when_failed" CHECK (("media"."status" = 'failed') = ("media"."failure" is not null));