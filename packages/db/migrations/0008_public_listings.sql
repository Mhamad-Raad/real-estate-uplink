CREATE INDEX "listings_public_map_idx" ON "listings" USING gist ((public_location::geometry)) WHERE status in ('published', 'reserved', 'sold', 'rented') and deleted_at is null;--> statement-breakpoint
CREATE INDEX "listings_public_filters_idx" ON "listings" USING btree ("deal","payment","property_type","area_id","price_usd_cents") WHERE status in ('published', 'reserved', 'sold', 'rented') and deleted_at is null;--> statement-breakpoint
CREATE INDEX "listings_public_newest_idx" ON "listings" USING btree ("published_at" DESC NULLS FIRST,"code") WHERE status in ('published', 'reserved', 'sold', 'rented') and deleted_at is null;--> statement-breakpoint
CREATE INDEX "listings_public_price_idx" ON "listings" USING btree ("price_usd_cents") WHERE status in ('published', 'reserved', 'sold', 'rented') and deleted_at is null;--> statement-breakpoint
DROP INDEX "listings_public_location_gist_idx";--> statement-breakpoint
DROP INDEX "listings_published_filters_idx";--> statement-breakpoint
DROP INDEX "listings_published_newest_idx";--> statement-breakpoint
DROP INDEX "listings_published_price_idx";