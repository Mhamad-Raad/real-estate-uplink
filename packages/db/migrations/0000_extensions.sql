-- PostGIS for locations and map queries, pg_trgm for text search. Both ship with the PostGIS image.
CREATE EXTENSION IF NOT EXISTS postgis;
--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS pg_trgm;
