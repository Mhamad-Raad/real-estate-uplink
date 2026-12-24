CREATE TABLE "staff_sign_in_locks" (
	"key" text PRIMARY KEY NOT NULL,
	"locks" integer NOT NULL,
	"first_locked_at" timestamp with time zone NOT NULL,
	"locked_until" timestamp with time zone NOT NULL,
	"until_reset" boolean DEFAULT false NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
DROP INDEX "staff_two_factors_staff_id_index";--> statement-breakpoint
ALTER TABLE "staff" ADD COLUMN "locale" "locale" DEFAULT 'ckb' NOT NULL;--> statement-breakpoint
ALTER TABLE "staff" ADD COLUMN "device_epoch" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "staff_two_factors" ADD COLUMN "pending_secret" text;--> statement-breakpoint
ALTER TABLE "staff_two_factors" ADD COLUMN "pending_secret_expires_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "staff_sign_in_locks_expires_at_index" ON "staff_sign_in_locks" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "staff_sessions_expires_at_index" ON "staff_sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "staff_verifications_expires_at_index" ON "staff_verifications" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "staff_two_factors_staff_id_index" ON "staff_two_factors" USING btree ("staff_id");