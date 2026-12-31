CREATE TABLE "backup_runs" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "backup_runs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"started_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone DEFAULT now() NOT NULL,
	"succeeded" boolean NOT NULL
);
--> statement-breakpoint
CREATE TABLE "backup_watch" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"state" jsonb NOT NULL,
	CONSTRAINT "backup_watch_one_row" CHECK ("backup_watch"."id" = 1)
);
--> statement-breakpoint
CREATE INDEX "backup_runs_succeeded_id_index" ON "backup_runs" USING btree ("succeeded","id");--> statement-breakpoint
-- The app role gets every privilege on new tables (migration 0003). The runs it may only read, so it
-- cannot claim a backup that was never made; the watch's own notes it may write.
DO $$
BEGIN
  EXECUTE format('REVOKE INSERT, UPDATE, DELETE ON backup_runs FROM %I', current_database() || '_app');
END
$$;
