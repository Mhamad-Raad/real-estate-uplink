ALTER TYPE "public"."listing_price_field" ADD VALUE 'installment_months' BEFORE 'deposit';--> statement-breakpoint
ALTER TABLE "listings" DROP CONSTRAINT "listings_public_location_with_location";--> statement-breakpoint
ALTER TABLE "listings" DROP CONSTRAINT "listings_owner_agreement_media_id_media_id_fk";
--> statement-breakpoint
ALTER TABLE "listings" ALTER COLUMN "official_price" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "listings" ALTER COLUMN "our_price" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "listings" ALTER COLUMN "price_usd_cents" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "listings" ALTER COLUMN "size_m2" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "listings" ALTER COLUMN "furnished" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "listings" ALTER COLUMN "area_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "listings" ALTER COLUMN "location" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "listings" ALTER COLUMN "public_location" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "listings" ALTER COLUMN "description_i18n" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "listings" ALTER COLUMN "owner_name" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "listings" ALTER COLUMN "owner_phone" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "listings" ALTER COLUMN "updated_by" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "listing_prices" ADD COLUMN "deal" "deal_type" NOT NULL;--> statement-breakpoint
ALTER TABLE "listing_prices" ADD COLUMN "rent_period" "rent_period";--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_owner_agreement_media_id_media_id_fk" FOREIGN KEY ("owner_agreement_media_id") REFERENCES "public"."media"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "listings_staff_updated_idx" ON "listings" USING btree ("updated_at","id") WHERE deleted_at is null;--> statement-breakpoint
CREATE INDEX "listings_staff_status_updated_idx" ON "listings" USING btree ("status","updated_at","id") WHERE deleted_at is null;--> statement-breakpoint
CREATE INDEX "listings_staff_price_idx" ON "listings" USING btree ("price_usd_cents","id") WHERE deleted_at is null;--> statement-breakpoint
ALTER TABLE "listing_prices" ADD CONSTRAINT "listing_prices_period_only_rent" CHECK (("listing_prices"."deal" = 'rent') = ("listing_prices"."rent_period" is not null));--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_terms_match_deal" CHECK (("listings"."deal" = 'rent') = ("listings"."rent_period" is not null) and ("listings"."deal" = 'rent') = ("listings"."payment" is null));--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_installments_complete" CHECK (("listings"."payment" is not distinct from 'installments') = ("listings"."down_payment" is not null and "listings"."monthly_payment" is not null and "listings"."installment_months" is not null));--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_deposit_only_rent" CHECK ("listings"."deposit" is null or "listings"."deal" = 'rent');--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_installment_months_max" CHECK ("listings"."installment_months" <= 360);--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_featured_complete" CHECK (("listings"."featured_until" is null) = ("listings"."featured_rank" is null));--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_public_location_exact" CHECK ("listings"."location_precision" = 'approximate' or ST_Equals("listings"."location"::geometry, "listings"."public_location"::geometry));--> statement-breakpoint
-- A change to a house's media that its reads or publishing can see bumps the house's version and
-- updated_at: a ready file added, deleted or changed in what reads show (status, house, order,
-- kind, privacy, size, variants, placeholder), or a file becoming ready or leaving ready. Upload progress
-- (uploading to processing) and the worker's bytes or checksum do not. A write that read the
-- photos then fails with a version conflict when they changed meanwhile. A ready file moved to
-- another house bumps both, the lower id first, so two opposite moves cannot deadlock. The trigger
-- locks the media row, then the house; house writes never lock media. A write to several files of
-- a house changes them in one statement (its triggers run after every row is locked) and never
-- locks the house before its files: it would hold the house while it waits for a file whose own
-- write waits for the house. If two such writes can overlap, each locks the media rows first, in
-- id order (`select … order by id for update`).
CREATE FUNCTION listings_bump_version_on_media() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  old_listing uuid;
  new_listing uuid;
BEGIN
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
--> statement-breakpoint
CREATE TRIGGER media_bumps_listing_version
  AFTER INSERT OR UPDATE OR DELETE ON media
  FOR EACH ROW EXECUTE FUNCTION listings_bump_version_on_media();
