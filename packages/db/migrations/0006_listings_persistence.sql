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
CREATE INDEX "listings_staff_updated_idx" ON "listings" USING btree ("updated_at" DESC NULLS LAST,"id" DESC NULLS LAST) WHERE deleted_at is null;--> statement-breakpoint
CREATE INDEX "listings_staff_status_updated_idx" ON "listings" USING btree ("status","updated_at" DESC NULLS LAST,"id" DESC NULLS LAST) WHERE deleted_at is null;--> statement-breakpoint
CREATE INDEX "listings_staff_price_idx" ON "listings" USING btree ("price_usd_cents","id") WHERE deleted_at is null;--> statement-breakpoint
ALTER TABLE "listing_prices" ADD CONSTRAINT "listing_prices_period_only_rent" CHECK (("listing_prices"."deal" = 'rent') = ("listing_prices"."rent_period" is not null));--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_terms_match_deal" CHECK (("listings"."deal" = 'rent') = ("listings"."rent_period" is not null) and ("listings"."deal" = 'rent') = ("listings"."payment" is null));--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_installments_complete" CHECK (("listings"."payment" is not distinct from 'installments') = ("listings"."down_payment" is not null and "listings"."monthly_payment" is not null and "listings"."installment_months" is not null));--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_deposit_only_rent" CHECK ("listings"."deposit" is null or "listings"."deal" = 'rent');--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_installment_months_max" CHECK ("listings"."installment_months" <= 360);--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_featured_complete" CHECK (("listings"."featured_until" is null) = ("listings"."featured_rank" is null));--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_public_location_exact" CHECK ("listings"."location_precision" = 'approximate' or ST_Equals("listings"."location"::geometry, "listings"."public_location"::geometry));--> statement-breakpoint
-- Every change to a house's media (photos, panoramas, its agreement) bumps the house's version:
-- uploads, reorders, deletes, cascaded clears and the worker's status changes alike. A write that
-- read the photos then fails with a version conflict when they changed meanwhile. A file moved to
-- another house bumps both. The trigger locks the media row, then the house; house writes never
-- lock media, so the two cannot deadlock.
CREATE FUNCTION listings_bump_version_on_media() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.listing_id IS NOT NULL THEN
      UPDATE listings SET version = version + 1 WHERE id = NEW.listing_id;
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    IF OLD.listing_id IS NOT NULL THEN
      UPDATE listings SET version = version + 1 WHERE id = OLD.listing_id;
    END IF;
  ELSIF NEW IS DISTINCT FROM OLD THEN
    IF OLD.listing_id IS NOT NULL THEN
      UPDATE listings SET version = version + 1 WHERE id = OLD.listing_id;
    END IF;
    IF NEW.listing_id IS NOT NULL AND NEW.listing_id IS DISTINCT FROM OLD.listing_id THEN
      UPDATE listings SET version = version + 1 WHERE id = NEW.listing_id;
    END IF;
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER media_bumps_listing_version
  AFTER INSERT OR UPDATE OR DELETE ON media
  FOR EACH ROW EXECUTE FUNCTION listings_bump_version_on_media();
