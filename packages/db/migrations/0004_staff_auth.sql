DROP INDEX "staff_two_factors_staff_id_index";--> statement-breakpoint
ALTER TABLE "staff" ADD COLUMN "locale" "locale" DEFAULT 'ckb' NOT NULL;--> statement-breakpoint
CREATE INDEX "staff_sessions_expires_at_index" ON "staff_sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "staff_verifications_expires_at_index" ON "staff_verifications" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "staff_two_factors_staff_id_index" ON "staff_two_factors" USING btree ("staff_id");