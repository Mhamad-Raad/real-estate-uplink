CREATE TABLE "backup_runs" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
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
CREATE INDEX "backup_runs_succeeded_finished_at_index" ON "backup_runs" USING btree ("succeeded","finished_at");--> statement-breakpoint
-- The app role gets every privilege on new tables (migration 0003). The runs it may only read, so it
-- cannot claim a backup that was never made; the watch's own notes it may write.
DO $$
BEGIN
  EXECUTE format('REVOKE INSERT, UPDATE, DELETE ON backup_runs FROM %I', current_database() || '_app');
END
$$;
