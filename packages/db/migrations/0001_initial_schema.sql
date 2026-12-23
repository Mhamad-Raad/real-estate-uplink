CREATE TYPE "public"."area_kind" AS ENUM('governorate', 'city', 'neighborhood');--> statement-breakpoint
CREATE TYPE "public"."currency" AS ENUM('USD', 'IQD');--> statement-breakpoint
CREATE TYPE "public"."deal_type" AS ENUM('sale', 'rent');--> statement-breakpoint
CREATE TYPE "public"."deed_type" AS ENUM('title_deed', 'agricultural', 'leasehold', 'other');--> statement-breakpoint
CREATE TYPE "public"."event_type" AS ENUM('view', 'tour_open', 'save', 'share', 'call_tap', 'whatsapp_tap');--> statement-breakpoint
CREATE TYPE "public"."feature_code" AS ENUM('parking', 'garden', 'balcony', 'elevator', 'generator', 'solar_power', 'water_tank', 'central_heating', 'air_conditioning', 'security', 'pool', 'storage', 'maid_room', 'well', 'fruit_trees', 'mountain_view');--> statement-breakpoint
CREATE TYPE "public"."home_section_layout" AS ENUM('carousel', 'ranked_row', 'list');--> statement-breakpoint
CREATE TYPE "public"."home_section_type" AS ENUM('manual', 'featured', 'hot', 'latest', 'saved_filter');--> statement-breakpoint
CREATE TYPE "public"."lead_channel" AS ENUM('call', 'whatsapp', 'callback');--> statement-breakpoint
CREATE TYPE "public"."lead_status" AS ENUM('new', 'contacted', 'visit_booked', 'negotiating', 'won', 'lost');--> statement-breakpoint
CREATE TYPE "public"."listing_price_field" AS ENUM('official_price', 'our_price', 'down_payment', 'monthly_payment', 'deposit');--> statement-breakpoint
CREATE TYPE "public"."listing_status" AS ENUM('draft', 'in_review', 'rejected', 'published', 'reserved', 'sold', 'rented', 'archived');--> statement-breakpoint
CREATE TYPE "public"."locale" AS ENUM('ckb', 'ar', 'en');--> statement-breakpoint
CREATE TYPE "public"."location_precision" AS ENUM('exact', 'approximate');--> statement-breakpoint
CREATE TYPE "public"."media_kind" AS ENUM('photo', 'panorama', 'document');--> statement-breakpoint
CREATE TYPE "public"."media_status" AS ENUM('uploading', 'processing', 'ready', 'failed');--> statement-breakpoint
CREATE TYPE "public"."payment_type" AS ENUM('cash', 'installments');--> statement-breakpoint
CREATE TYPE "public"."preferred_time" AS ENUM('morning', 'afternoon', 'evening', 'any');--> statement-breakpoint
CREATE TYPE "public"."property_type" AS ENUM('house', 'apartment', 'farm');--> statement-breakpoint
CREATE TYPE "public"."rent_period" AS ENUM('monthly', 'yearly');--> statement-breakpoint
CREATE TYPE "public"."staff_role" AS ENUM('owner', 'admin', 'agent', 'photographer', 'viewer');--> statement-breakpoint
CREATE TYPE "public"."submission_status" AS ENUM('new', 'contacted', 'visit_planned', 'converted', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."tour_status" AS ENUM('draft', 'published');--> statement-breakpoint
CREATE SEQUENCE "public"."listing_code_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE SEQUENCE "public"."submission_reference_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE TABLE "areas" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"parent_id" uuid,
	"kind" "area_kind" NOT NULL,
	"name_i18n" jsonb NOT NULL,
	"aliases" text[] DEFAULT '{}'::text[] NOT NULL,
	"search_text" text DEFAULT '' NOT NULL,
	"boundary" geography(Polygon, 4326),
	"centroid" geography(Point, 4326),
	"map_view" jsonb,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "audit_log_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"actor_id" uuid,
	"action" text NOT NULL,
	"entity" text NOT NULL,
	"entity_id" text NOT NULL,
	"before" jsonb,
	"after" jsonb,
	"ip" text,
	"request_id" text,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "events" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "events_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"type" "event_type" NOT NULL,
	"listing_id" uuid NOT NULL,
	"install_id" text NOT NULL,
	"hour" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "idempotency_keys" (
	"scope" text NOT NULL,
	"key" text NOT NULL,
	"request_hash" text NOT NULL,
	"claim_id" uuid NOT NULL,
	"response_status" smallint,
	"response_body" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "idempotency_keys_scope_key_pk" PRIMARY KEY("scope","key")
);
--> statement-breakpoint
CREATE TABLE "rate_limits" (
	"key" text NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"hits" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "rate_limits_key_window_start_pk" PRIMARY KEY("key","window_start")
);
--> statement-breakpoint
CREATE TABLE "home_sections" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"type" "home_section_type" NOT NULL,
	"layout" "home_section_layout" DEFAULT 'carousel' NOT NULL,
	"title_i18n" jsonb NOT NULL,
	"city_id" uuid,
	"filter" jsonb,
	"item_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"max_items" smallint DEFAULT 10 NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "leads" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"listing_id" uuid,
	"channel" "lead_channel" NOT NULL,
	"name" text,
	"phone" text,
	"preferred_time" "preferred_time",
	"install_id" text,
	"locale" "locale",
	"status" "lead_status" DEFAULT 'new' NOT NULL,
	"assigned_to" uuid,
	"notes" text,
	"is_sample" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "leads_phone_e164" CHECK ("leads"."phone" ~ '^\+[1-9][0-9]{7,14}$')
);
--> statement-breakpoint
CREATE TABLE "listing_prices" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"listing_id" uuid NOT NULL,
	"field" "listing_price_field" NOT NULL,
	"old_value" bigint,
	"new_value" bigint,
	"currency" "currency" NOT NULL,
	"changed_by" uuid NOT NULL,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "listing_scores" (
	"listing_id" uuid PRIMARY KEY NOT NULL,
	"hot_score" double precision DEFAULT 0 NOT NULL,
	"computed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "listings" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"code" text NOT NULL,
	"status" "listing_status" DEFAULT 'draft' NOT NULL,
	"property_type" "property_type" NOT NULL,
	"deal" "deal_type" NOT NULL,
	"payment" "payment_type",
	"currency" "currency" NOT NULL,
	"official_price" bigint,
	"our_price" bigint,
	"price_usd_cents" bigint,
	"down_payment" bigint,
	"monthly_payment" bigint,
	"installment_months" smallint,
	"rent_period" "rent_period",
	"deposit" bigint,
	"bedrooms" smallint,
	"bathrooms" smallint,
	"size_m2" integer,
	"land_m2" integer,
	"floors" smallint,
	"floor_number" smallint,
	"year_built" smallint,
	"furnished" boolean,
	"features" "feature_code"[] DEFAULT '{}'::feature_code[] NOT NULL,
	"deed_type" "deed_type",
	"area_id" uuid,
	"location" geography(Point, 4326),
	"public_location" geography(Point, 4326),
	"location_precision" "location_precision" DEFAULT 'exact' NOT NULL,
	"address_i18n" jsonb,
	"title_i18n" jsonb NOT NULL,
	"description_i18n" jsonb,
	"search_text" text DEFAULT '' NOT NULL,
	"owner_name" text,
	"owner_phone" text,
	"internal_notes" text,
	"owner_agreement_media_id" uuid,
	"featured_until" timestamp with time zone,
	"featured_rank" integer,
	"published_at" timestamp with time zone,
	"closed_at" timestamp with time zone,
	"photographer_id" uuid,
	"created_by" uuid NOT NULL,
	"updated_by" uuid,
	"is_sample" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "listings_code_unique" UNIQUE("code"),
	CONSTRAINT "listings_prices_positive" CHECK ("listings"."official_price" > 0 and "listings"."our_price" > 0),
	CONSTRAINT "listings_our_price_not_above_official" CHECK ("listings"."our_price" <= "listings"."official_price"),
	CONSTRAINT "listings_installment_months_positive" CHECK ("listings"."installment_months" > 0),
	CONSTRAINT "listings_amounts_not_negative" CHECK ("listings"."down_payment" >= 0 and "listings"."monthly_payment" >= 0 and "listings"."deposit" >= 0),
	CONSTRAINT "listings_public_location_with_location" CHECK (("listings"."location" is null) = ("listings"."public_location" is null)),
	CONSTRAINT "listings_owner_phone_e164" CHECK ("listings"."owner_phone" ~ '^\+[1-9][0-9]{7,14}$')
);
--> statement-breakpoint
CREATE TABLE "media" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"listing_id" uuid,
	"submission_id" uuid,
	"kind" "media_kind" NOT NULL,
	"storage_key" text NOT NULL,
	"status" "media_status" DEFAULT 'uploading' NOT NULL,
	"width" integer,
	"height" integer,
	"bytes" bigint,
	"variants" jsonb,
	"placeholder" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_private" boolean DEFAULT false NOT NULL,
	"checksum" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "media_belongs_to_one" CHECK (num_nonnulls("media"."listing_id", "media"."submission_id") <= 1),
	CONSTRAINT "media_private_when_personal" CHECK ("media"."is_private" or ("media"."kind" <> 'document' and "media"."submission_id" is null))
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid
);
--> statement-breakpoint
CREATE TABLE "staff" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"role" "staff_role" DEFAULT 'viewer' NOT NULL,
	"banned" boolean DEFAULT false NOT NULL,
	"ban_reason" text,
	"ban_expires" timestamp with time zone,
	"two_factor_enabled" boolean DEFAULT false NOT NULL,
	"is_sample" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "staff_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "staff_accounts" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"staff_id" uuid NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "staff_sessions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"staff_id" uuid NOT NULL,
	"token" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"impersonated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "staff_sessions_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "staff_two_factors" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"staff_id" uuid NOT NULL,
	"secret" text NOT NULL,
	"backup_codes" text NOT NULL,
	"verified" boolean DEFAULT false NOT NULL,
	"failed_verification_count" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "staff_verifications" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "submissions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"reference" text NOT NULL,
	"owner_name" text NOT NULL,
	"owner_phone" text NOT NULL,
	"area_id" uuid,
	"property_type" "property_type" NOT NULL,
	"deal" "deal_type" NOT NULL,
	"asking_price" bigint,
	"currency" "currency",
	"bedrooms" smallint,
	"size_m2" integer,
	"notes" text,
	"locale" "locale" NOT NULL,
	"consent_at" timestamp with time zone NOT NULL,
	"install_id" text NOT NULL,
	"status" "submission_status" DEFAULT 'new' NOT NULL,
	"reject_reason" text,
	"listing_id" uuid,
	"assigned_to" uuid,
	"is_sample" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "submissions_reference_unique" UNIQUE("reference"),
	CONSTRAINT "submissions_owner_phone_e164" CHECK ("submissions"."owner_phone" ~ '^\+[1-9][0-9]{7,14}$'),
	CONSTRAINT "submissions_asking_price_positive" CHECK ("submissions"."asking_price" > 0)
);
--> statement-breakpoint
CREATE TABLE "tour_hotspots" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"scene_id" uuid NOT NULL,
	"key" text NOT NULL,
	"yaw" double precision NOT NULL,
	"pitch" double precision NOT NULL,
	"title_i18n" jsonb NOT NULL,
	"body_i18n" jsonb,
	"icon" text
);
--> statement-breakpoint
CREATE TABLE "tour_links" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"from_scene_id" uuid NOT NULL,
	"to_scene_id" uuid NOT NULL,
	"yaw" double precision NOT NULL,
	"pitch" double precision NOT NULL,
	"label_i18n" jsonb,
	"target_yaw" double precision,
	CONSTRAINT "tour_links_not_to_itself" CHECK ("tour_links"."from_scene_id" <> "tour_links"."to_scene_id")
);
--> statement-breakpoint
CREATE TABLE "tour_scenes" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"tour_id" uuid NOT NULL,
	"key" text NOT NULL,
	"media_id" uuid NOT NULL,
	"name_i18n" jsonb NOT NULL,
	"floor" smallint,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"initial_yaw" double precision DEFAULT 0 NOT NULL,
	"initial_pitch" double precision DEFAULT 0 NOT NULL,
	"tiles" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tours" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"listing_id" uuid NOT NULL,
	"status" "tour_status" DEFAULT 'draft' NOT NULL,
	"start_scene_id" uuid,
	"version" integer DEFAULT 1 NOT NULL,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "areas" ADD CONSTRAINT "areas_parent_id_areas_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."areas"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actor_id_staff_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."staff"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "home_sections" ADD CONSTRAINT "home_sections_city_id_areas_id_fk" FOREIGN KEY ("city_id") REFERENCES "public"."areas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_assigned_to_staff_id_fk" FOREIGN KEY ("assigned_to") REFERENCES "public"."staff"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing_prices" ADD CONSTRAINT "listing_prices_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing_prices" ADD CONSTRAINT "listing_prices_changed_by_staff_id_fk" FOREIGN KEY ("changed_by") REFERENCES "public"."staff"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing_scores" ADD CONSTRAINT "listing_scores_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_area_id_areas_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."areas"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_owner_agreement_media_id_media_id_fk" FOREIGN KEY ("owner_agreement_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_photographer_id_staff_id_fk" FOREIGN KEY ("photographer_id") REFERENCES "public"."staff"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_created_by_staff_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."staff"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_updated_by_staff_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."staff"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media" ADD CONSTRAINT "media_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media" ADD CONSTRAINT "media_submission_id_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_updated_by_staff_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."staff"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_accounts" ADD CONSTRAINT "staff_accounts_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_sessions" ADD CONSTRAINT "staff_sessions_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_sessions" ADD CONSTRAINT "staff_sessions_impersonated_by_staff_id_fk" FOREIGN KEY ("impersonated_by") REFERENCES "public"."staff"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_two_factors" ADD CONSTRAINT "staff_two_factors_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_area_id_areas_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."areas"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_assigned_to_staff_id_fk" FOREIGN KEY ("assigned_to") REFERENCES "public"."staff"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tour_hotspots" ADD CONSTRAINT "tour_hotspots_scene_id_tour_scenes_id_fk" FOREIGN KEY ("scene_id") REFERENCES "public"."tour_scenes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tour_links" ADD CONSTRAINT "tour_links_from_scene_id_tour_scenes_id_fk" FOREIGN KEY ("from_scene_id") REFERENCES "public"."tour_scenes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tour_links" ADD CONSTRAINT "tour_links_to_scene_id_tour_scenes_id_fk" FOREIGN KEY ("to_scene_id") REFERENCES "public"."tour_scenes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tour_scenes" ADD CONSTRAINT "tour_scenes_tour_id_tours_id_fk" FOREIGN KEY ("tour_id") REFERENCES "public"."tours"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tour_scenes" ADD CONSTRAINT "tour_scenes_media_id_media_id_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tours" ADD CONSTRAINT "tours_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tours" ADD CONSTRAINT "tours_start_scene_id_tour_scenes_id_fk" FOREIGN KEY ("start_scene_id") REFERENCES "public"."tour_scenes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "areas_parent_id_index" ON "areas" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "areas_kind_index" ON "areas" USING btree ("kind");--> statement-breakpoint
CREATE INDEX "areas_search_text_trgm_idx" ON "areas" USING gin ("search_text" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "areas_boundary_gist_idx" ON "areas" USING gist ("boundary");--> statement-breakpoint
CREATE INDEX "audit_log_entity_entity_id_at_index" ON "audit_log" USING btree ("entity","entity_id","at");--> statement-breakpoint
CREATE INDEX "audit_log_actor_id_at_index" ON "audit_log" USING btree ("actor_id","at");--> statement-breakpoint
CREATE UNIQUE INDEX "events_once_per_hour_idx" ON "events" USING btree ("type","listing_id","install_id","hour");--> statement-breakpoint
CREATE INDEX "events_listing_id_created_at_index" ON "events" USING btree ("listing_id","created_at");--> statement-breakpoint
CREATE INDEX "idempotency_keys_expires_at_index" ON "idempotency_keys" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "rate_limits_expires_at_index" ON "rate_limits" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "home_sections_city_id_sort_order_index" ON "home_sections" USING btree ("city_id","sort_order");--> statement-breakpoint
CREATE INDEX "leads_status_created_at_index" ON "leads" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "leads_listing_id_index" ON "leads" USING btree ("listing_id");--> statement-breakpoint
CREATE INDEX "leads_assigned_to_index" ON "leads" USING btree ("assigned_to");--> statement-breakpoint
CREATE INDEX "listing_prices_listing_id_changed_at_index" ON "listing_prices" USING btree ("listing_id","changed_at");--> statement-breakpoint
CREATE INDEX "listing_prices_changed_by_index" ON "listing_prices" USING btree ("changed_by");--> statement-breakpoint
CREATE INDEX "listings_location_gist_idx" ON "listings" USING gist ("location");--> statement-breakpoint
CREATE INDEX "listings_public_location_gist_idx" ON "listings" USING gist ("public_location");--> statement-breakpoint
CREATE INDEX "listings_search_text_trgm_idx" ON "listings" USING gin ("search_text" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "listings_published_filters_idx" ON "listings" USING btree ("deal","payment","property_type","area_id","price_usd_cents") WHERE status = 'published' and deleted_at is null;--> statement-breakpoint
CREATE INDEX "listings_published_newest_idx" ON "listings" USING btree ("published_at" DESC NULLS LAST) WHERE status = 'published' and deleted_at is null;--> statement-breakpoint
CREATE INDEX "listings_published_price_idx" ON "listings" USING btree ("price_usd_cents") WHERE status = 'published' and deleted_at is null;--> statement-breakpoint
CREATE INDEX "listings_featured_idx" ON "listings" USING btree ("featured_rank") WHERE featured_until is not null;--> statement-breakpoint
CREATE INDEX "listings_area_id_index" ON "listings" USING btree ("area_id");--> statement-breakpoint
CREATE INDEX "listings_status_index" ON "listings" USING btree ("status");--> statement-breakpoint
CREATE INDEX "listings_photographer_id_index" ON "listings" USING btree ("photographer_id");--> statement-breakpoint
CREATE INDEX "listings_created_by_index" ON "listings" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "listings_updated_by_index" ON "listings" USING btree ("updated_by");--> statement-breakpoint
CREATE INDEX "listings_owner_agreement_media_id_index" ON "listings" USING btree ("owner_agreement_media_id");--> statement-breakpoint
CREATE INDEX "media_listing_id_sort_order_index" ON "media" USING btree ("listing_id","sort_order");--> statement-breakpoint
CREATE INDEX "media_submission_id_index" ON "media" USING btree ("submission_id");--> statement-breakpoint
CREATE INDEX "staff_accounts_staff_id_index" ON "staff_accounts" USING btree ("staff_id");--> statement-breakpoint
CREATE INDEX "staff_sessions_staff_id_index" ON "staff_sessions" USING btree ("staff_id");--> statement-breakpoint
CREATE INDEX "staff_sessions_impersonated_by_index" ON "staff_sessions" USING btree ("impersonated_by");--> statement-breakpoint
CREATE INDEX "staff_two_factors_staff_id_index" ON "staff_two_factors" USING btree ("staff_id");--> statement-breakpoint
CREATE INDEX "staff_verifications_identifier_index" ON "staff_verifications" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "submissions_status_created_at_index" ON "submissions" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "submissions_assigned_to_index" ON "submissions" USING btree ("assigned_to");--> statement-breakpoint
CREATE INDEX "submissions_install_id_index" ON "submissions" USING btree ("install_id");--> statement-breakpoint
CREATE INDEX "submissions_listing_id_index" ON "submissions" USING btree ("listing_id");--> statement-breakpoint
CREATE INDEX "submissions_area_id_index" ON "submissions" USING btree ("area_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tour_hotspots_scene_id_key_index" ON "tour_hotspots" USING btree ("scene_id","key");--> statement-breakpoint
CREATE INDEX "tour_links_from_scene_id_index" ON "tour_links" USING btree ("from_scene_id");--> statement-breakpoint
CREATE INDEX "tour_links_to_scene_id_index" ON "tour_links" USING btree ("to_scene_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tour_scenes_tour_id_key_index" ON "tour_scenes" USING btree ("tour_id","key");--> statement-breakpoint
CREATE INDEX "tour_scenes_tour_id_sort_order_index" ON "tour_scenes" USING btree ("tour_id","sort_order");--> statement-breakpoint
CREATE INDEX "tour_scenes_media_id_index" ON "tour_scenes" USING btree ("media_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tours_listing_id_index" ON "tours" USING btree ("listing_id");--> statement-breakpoint
CREATE INDEX "tours_start_scene_id_index" ON "tours" USING btree ("start_scene_id");