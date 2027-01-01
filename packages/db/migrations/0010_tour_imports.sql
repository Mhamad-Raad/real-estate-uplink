-- No tour was ever made but the samples': their rooms were kept without the images' keys. They go, and
-- seeding again adds them whole. A tour of any other house would lose its images here, so it stops
-- the migration instead.
DO $$
DECLARE
	codes text;
BEGIN
	SELECT string_agg(l."code", ', ' ORDER BY l."code") INTO codes
		FROM "tours" t JOIN "listings" l ON l."id" = t."listing_id" WHERE NOT l."is_sample";
	IF codes IS NOT NULL THEN
		RAISE EXCEPTION 'Houses that are not a sample have a tour, whose images this migration cannot keep: %', codes;
	END IF;
END $$;--> statement-breakpoint
DELETE FROM "tours" WHERE "listing_id" IN (SELECT "id" FROM "listings" WHERE "is_sample");--> statement-breakpoint
DELETE FROM "media" WHERE "kind" = 'panorama' AND "storage_key" LIKE 'samples/panoramas/%';--> statement-breakpoint
CREATE TYPE "public"."tour_import_status" AS ENUM('running', 'finished', 'cancelled', 'expired');--> statement-breakpoint
CREATE TABLE "tour_import_rooms" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"import_id" uuid NOT NULL,
	"key" text NOT NULL,
	"sort_order" integer NOT NULL,
	"source_room_id" text NOT NULL,
	"name_i18n" jsonb NOT NULL,
	"media_id" uuid,
	"face_size" integer NOT NULL,
	"tile_size" integer NOT NULL,
	"overlap" integer NOT NULL,
	"initial_yaw" double precision NOT NULL,
	"initial_pitch" double precision NOT NULL,
	"links" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tour_imports" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"listing_id" uuid NOT NULL,
	"status" "tour_import_status" DEFAULT 'running' NOT NULL,
	"folder_hash" text NOT NULL,
	"start_scene_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tour_scenes" ALTER COLUMN "floor" SET DEFAULT 0;--> statement-breakpoint
ALTER TABLE "tour_scenes" ALTER COLUMN "floor" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "tour_scenes" ADD COLUMN "is_name_by_staff" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "tour_scenes" ADD COLUMN "source_room_id" text;--> statement-breakpoint
ALTER TABLE "tours" ADD COLUMN "published" jsonb;--> statement-breakpoint
ALTER TABLE "tours" ADD COLUMN "published_version" integer;--> statement-breakpoint
ALTER TABLE "tour_import_rooms" ADD CONSTRAINT "tour_import_rooms_import_id_tour_imports_id_fk" FOREIGN KEY ("import_id") REFERENCES "public"."tour_imports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tour_import_rooms" ADD CONSTRAINT "tour_import_rooms_media_id_media_id_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tour_imports" ADD CONSTRAINT "tour_imports_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "tour_import_rooms_import_id_key_index" ON "tour_import_rooms" USING btree ("import_id","key");--> statement-breakpoint
CREATE UNIQUE INDEX "tour_import_rooms_media_id_index" ON "tour_import_rooms" USING btree ("media_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tour_imports_listing_id_index" ON "tour_imports" USING btree ("listing_id");--> statement-breakpoint
CREATE INDEX "tour_imports_running_idx" ON "tour_imports" USING btree ("updated_at") WHERE status = 'running';--> statement-breakpoint
ALTER TABLE "tour_scenes" DROP COLUMN "tiles";--> statement-breakpoint
ALTER TABLE "tours" ADD CONSTRAINT "tours_published_whole" CHECK (("tours"."status" = 'published') = ("tours"."published" is not null)
        and ("tours"."published" is null) = ("tours"."published_version" is null)
        and ("tours"."published" is null or "tours"."published_at" is not null));--> statement-breakpoint
-- As in migration 0006, but the rooms of a tour import no longer bump the house's version: no house
-- read shows them, and a folder of 25 rooms would refuse every save of an open house form meanwhile.
CREATE OR REPLACE FUNCTION listings_bump_version_on_media() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  old_listing uuid;
  new_listing uuid;
BEGIN
  -- NEW is null on a delete, OLD on an insert.
  IF coalesce(NEW.content_type, OLD.content_type) = 'application/vnd.uplink.room-pack' THEN
    RETURN NULL;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.status = 'ready' THEN new_listing := NEW.listing_id; END IF;
  ELSIF TG_OP = 'DELETE' THEN
    IF OLD.status = 'ready' THEN old_listing := OLD.listing_id; END IF;
  ELSIF (OLD.status = 'ready' OR NEW.status = 'ready') AND (
    OLD.status IS DISTINCT FROM NEW.status
    OR OLD.listing_id IS DISTINCT FROM NEW.listing_id
    OR OLD.sort_order IS DISTINCT FROM NEW.sort_order
    OR OLD.kind IS DISTINCT FROM NEW.kind
    OR OLD.is_private IS DISTINCT FROM NEW.is_private
    OR OLD.width IS DISTINCT FROM NEW.width
    OR OLD.height IS DISTINCT FROM NEW.height
    OR OLD.variants IS DISTINCT FROM NEW.variants
    OR OLD.placeholder IS DISTINCT FROM NEW.placeholder
  ) THEN
    old_listing := OLD.listing_id;
    new_listing := NEW.listing_id;
  END IF;
  -- least and greatest skip nulls: one house when only one side has one.
  UPDATE listings SET version = version + 1, updated_at = now()
    WHERE id = least(old_listing, new_listing);
  IF old_listing <> new_listing THEN
    UPDATE listings SET version = version + 1, updated_at = now()
      WHERE id = greatest(old_listing, new_listing);
  END IF;
  RETURN NULL;
END;
$$;
