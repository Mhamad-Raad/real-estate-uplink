# Project memory

The working memory of this repo for coding agents. Read it at the start of every session.
Update it in every task's pull request and at the end of every iteration (see `CLAUDE.md`).

Keep it short and current: rewrite sections instead of piling up history. Under 300 lines.
Facts only. No secrets, keys, passwords or personal data.

## Where we are

- **Current iteration:** 1 — Every screen with sample data
- **Last finished:** Iteration 0 (v0.0.0), closed on the simulators by owner decision; the real-phone spike
  checks and the look approval moved to the end of Iteration 1
- **Done in Iteration 1:** contracts and sample data, `packages/api-client`, both apps wired to it; first
  launch (#64); every dashboard page (#44, #45) and its speed check in CI (#49, job "Dashboard speed", a
  required check on `main`); on the mobile app Home, search and results (#39), house page, contact sheet
  and saved houses (#40), the 360° tour (#41), List your house, Settings, About, Privacy and Terms (#42),
  motion and haptics (#43, `feat/i1-motion-haptics`); Kurdish letters join on the map in both apps (#130)
- **Next task:** preview builds (#46), then the real-phone checks (#47)
- **Tours come as Pano2VR output folders (owner, 2026-12-25), not as loose 360° photos:** Iteration 4 builds
  the dashboard import around that folder (#101, changes PLAN §8)
- **Owner to review:** the Kurdish and Arabic wording of the sample houses
  (`packages/contracts/src/samples/*-listings.ts`, `areas.ts`, `media.ts`), and of Home, search, the house
  page, contact sheet and saved tab (`packages/i18n/src/messages/{ckb,ar}/{home,search,listing,contact,saved}.ts`;
  for example the contact bar's "Call / WhatsApp / Contact" and the WhatsApp greeting)
- **Owner to review:** the Kurdish and Arabic words of the dashboard sign-in, overview, houses table and
  house editor (`packages/i18n/src/messages/{ckb,ar}/dashboard-{auth,overview,houses,houses-table}.ts`),
  (newest there: the new house page, the refusal reasons, the view-only and price history words),
  the upload words (`dashboard-uploads.ts`), adding a tour (`dashboard-tour-import.ts`), and of the dashboard ops pages (`dashboard-{tours,submissions,leads,home-sections,areas,team,settings,activity}.ts`)
- **Owner to review:** the Kurdish and Arabic words of the backup emails
  (`packages/i18n/src/messages/{ckb,ar}/backup-email.ts`)
- **Iteration 2 runs in parallel (owner's choice):** the backend foundation is merged (#63): API skeleton,
  `packages/db`, local Docker, `can()`, audit log, rate limits, idempotency keys. Areas, settings and
  `GET /v1/public/app-config` are done (#59, #60). Staff sign-in (#56) is merged (#82):
  password, TOTP with recovery, known-device cookie, pauses, reset email, staff-only
  `/v1/docs`, and the real `ResolveActor` for the areas and settings routes; the first owner comes from
  `pnpm --filter @uplink/api bootstrap-owner`. The HTTP adapter and the dashboard on the real API
  (#61, #78) are done: with `API_PRIVATE_ORIGIN` set, sign-in (password, code or backup code, two-factor
  setup, reset, invite), sign-out, the session check, Areas and Settings use the API through the
  dashboard's same-origin `/v1/staff/*`; the rest stays on samples. Open: US prices are not yet
  recomputed when the exchange rate changes (#67);
  production settings rows need a one-time bootstrap (#76); the dashboard archives and restores areas,
  marks archived ones and shows
  rule errors in words (#77)
- **Iteration 3 started early:** the listings domain, write use cases, Drizzle adapters (migration 0006)
  and staff routes under `/v1/staff/listings` are built (#94, API part). The public house reads (list, map
  pins, house page, similar) and the private-field tests are built too (#95, #96); the mobile app reads
  them when built with `EXPO_PUBLIC_API_URL` (`apps/mobile/src/mocks/real-public.ts`), and runs on samples
  without it. Only team builds take the address, and there the contact and submit forms fail, until their
  routes exist. The dashboard houses table, the editor, photo order and the new
  "Add a house" page (`/houses/new`) use the API when it is configured. Photo and agreement uploads are in
  the photos tab (#94, `features/houses/editor/uploads`): `e2e:api` sends real files, publishes the house
  and finds it in the public list
- **Media uploads and worker jobs (#92, #93), API and worker side:** photos, rooms and the private owner
  agreement (`apps/api/src/modules/media`). It relies on the `media` → `listings.version` trigger and the
  agreement's `ON DELETE RESTRICT` from migration 0006; its own migration is 0007. The photos it orders and
  counts are the ones the listings module shows (`isShownPhoto`: ready, not private). Open: R2 needs a CORS
  rule on the private bucket that lets the dashboard's address PUT parts and GET the agreement, and one on
  the public bucket (or its media domain) that lets it GET: the tour editor fetches panoramas as data; PDF
  agreements are kept as sent (no metadata strip); the CDN may keep a removed photo for up to a year until we
  clear it there on removal (needs the media domain and a Cloudflare token)
- **Local stack and backups done (#62, local part):** `pnpm db:up` builds our Postgres image (PostGIS plus
  pgBackRest), WAL goes to MinIO as it closes; `pnpm db:backup` takes a full backup, `pnpm db:restore-test`
  proves it restores. Staging files are in `infra/staging` (Caddyfile, compose, backup cron), not deployed;
  #62 stays open for staging
- **Owner to buy or give for staging:**
  1. A VPS: Hetzner, 8 GB RAM, Ubuntu LTS, with an SSH key for deploys.
  2. A domain on Cloudflare, with two staging names (API and dashboard) pointing at the VPS. Use A records
     only, no AAAA: Docker without IPv6 set up passes IPv6 connections to Caddy through its own proxy, so
     Caddy would see a Docker address instead of Cloudflare's, ignore CF-Connecting-IP and put every
     client in one rate limit bucket. Proxied, SSL mode "Full (strict)". Add a Compression Rule that
     turns compression off for the API name, and for `/v1/*` on the dashboard name, which serves the staff
     API (compressed answers that mix secrets with what a client sent can leak them: BREACH). Optional hardening: Authenticated Origin Pulls, so the origin accepts only
     Cloudflare's client certificate (needs Caddy `client_auth` with Cloudflare's origin-pull CA).
  3. Cloudflare R2 turned on (needs a payment card, free tier first): one bucket for backups and an R2 API
     token limited to that bucket (account id, key id, secret). No bucket lock rule (see DECISIONS).
  4. A backup passphrase made once (`openssl rand -base64 48`) and kept safe outside the server too:
     without it no backup can be restored.
     These go in `infra/staging/.env` on the server only. Then:
  - a Hetzner Cloud Firewall (outside the host) allowing 80/443 only from Cloudflare's ranges, plus SSH.
    Not ufw: Docker writes its own iptables rules and published ports skip ufw;
  - cron from `infra/staging/backup.cron` and log rotation from `infra/staging/backup.logrotate`;
  - first deploy, in this order, from the checkout (`c` = `docker compose -f infra/staging/compose.yml`):
    1. `c up -d --build --wait postgres`
    2. `c exec -u postgres postgres pgbackrest --stanza=uplink stanza-create`
    3. `c run --rm migrate`
    4. the first full backup: `sh infra/staging/backup.sh` (after the migrations, which make the table it
       writes its result to)
    5. `sh infra/staging/create-api-login.sh`, with the API login password made by `openssl rand -hex 32`
       (the same one goes in `DATABASE_URL` of `.env.api`)
    6. `c up -d --wait`
    7. the first owner account, who gets a link to choose a password (and later the backup alerts). The
       script needs the owner login; it is passed by name, so `ps` and the shell history never show it:
       `printf 'Migration login: ' && read -rs DATABASE_MIGRATION_URL && export DATABASE_MIGRATION_URL`
       (type `postgres://uplink:<POSTGRES_PASSWORD>@postgres:5432/uplink_staging`), then
       `c run --rm -e DATABASE_MIGRATION_URL api node apps/api/src/bootstrap-owner.ts --name "…" --email "…"`,
       then `unset DATABASE_MIGRATION_URL`
  - the deploy workflow with the API and dashboard images (not written yet);
  - turn on the outside check: repository variable `STAGING_API_ORIGIN` = `https://<API host>` (GitHub,
    Settings, Actions variables). Until then `.github/workflows/staging-backups.yml` is skipped. Run it once
    by hand after setting it, and make sure Cloudflare does not challenge it.
  - `DATABASE_MIGRATION_URL` must not be in `.env.api`: the API and the worker refuse to start with it in
    production. `bootstrap-owner` is the one script that takes it.
- **Backup alerts (#84):** `infra/staging/backup.sh` (cron) writes each run into `backup_runs`, which the API
  login can only read. The worker looks every minute, in production only, and emails every active owner in
  their language: the newest run failed, no good run for 26 hours (or never), or pushes of WAL failed for over
  5 minutes. That last one stays open until a full backup begun after the last failed push succeeds, because
  pgBackRest throws WAL away past its 4 GiB queue limit and reports success; `sh infra/staging/backup.sh`
  closes it at once, else the nightly run does. Once per problem, daily while it lasts, and when it is over;
  a failed email waits 5 minutes, then longer, up to an hour. What the watch knows is one row, `backup_watch`,
  changed under a lock. `GET /health/backups` reads that row: 503 for an open problem and also when the
  watch was silent for 10 minutes (so always on a developer's computer, where it does not run). A clock
  that was ahead for a while does not silence it: stored times more than 2 minutes ahead are brought back, runs
  are ordered by id, and the first nightly run after it clears a "late" that a wrong date caused. The daily
  GitHub check asks it, and works without our worker, mail or server. GitHub turns schedules off after 60 days
  without a commit in a public repo, and emails a warning first
- **Private sample houses (a photographer's real tours, private use only):** made with `import-pano2vr`
  and `cut-photos` into a folder outside the repo. To see them as UPL-0101 (house, Slemani, sale) and
  UPL-0102 (apartment, Erbil, rent), run both with `UPLINK_PRIVATE_SAMPLES=<absolute folder>`:
  `pnpm --filter @uplink/tour-viewer serve-test-tour` and `pnpm dev:dashboard`. Only those pass it on:
  `pnpm dev` goes through turbo, whose strict env mode drops it. Only `next dev` reads them; builds
  never do. Never commit them, upload them, or show them in PR screenshots or CI. The mobile app and
  the database seed do not read them yet
- **Owner to give:** the ckb, ar and en room names of the two private sample tours. Today they are English
  only (house 1 from the tour's titles, house 2 picked by looking), repeated in the `ckb` field
- **Owner to review:** the staff email words (`packages/i18n/src/messages/*/staff-email.ts`)
- **Waiting on the owner:** install the free Renovate app on the repo (https://github.com/apps/renovate).
  Until then `renovate.json` does nothing
- **Owner to review (drafts, not final legal text):** About, Privacy and Terms in ckb, ar and en
  (`packages/i18n/src/messages/*/settings.ts`, `legal`), and the List your house words (`*/submit.ts`).
  Privacy follows PLAN §10 (forms, install number, counted events, location, `tiles.openfreemap.org`,
  error reports, 24-month deletion); a lawyer or the owner must approve it before beta
- **Owner to word:** the iOS photos reason (`NSPhotoLibraryUsageDescription`, now the image picker's English
  default). The system picker does not ask, but the store upload checks the text is there
- **Owner to word:** the iOS reason for asking location (`NSLocationWhenInUseUsageDescription`), in ckb, ar
  and en. Needed before the first TestFlight upload. A draft English line sits in the `expo-location` plugin
  in `app.config.ts`; the city step's "Use my location" shows it. The ckb and ar versions need Expo
  `locales` (InfoPlist strings), added with the final words
- **Owner to check:** the Kurdish and Arabic words of the intro, city step and update screen
  (`messages/<locale>/onboarding.ts`, `update.ts`), drafted for a native speaker's review. The intro uses
  two sample photos (`assets/samples`); swap in the owner's real houses before launch
- **Before the first iOS release:** add `ios.appStoreUrl` to `app.config.ts` once the app exists in App
  Store Connect. Until then the update screen's button on iOS says to look for the app in the store

## How to run Spike A on a real phone (end of Iteration 1)

1. Build a release app with the kit, in `apps/mobile`: `EXPO_PUBLIC_SHOW_KIT=1 pnpm exec expo run:ios
--configuration Release --device` (iOS 26 iPhone) or `… expo run:android --variant release --device`
   (mid-range Android). Debug builds measure the debugger, not the app.
2. Settings → Kit → "Glass spike". 200 large cards under the glass top bar and a floating glass panel.
3. Pick a mode, tap Run, do not touch the screen for 20 s, screenshot the panel. Do it for Auto, Blur, Tint and
   Solid. `e2e/glass-spike.yaml` does one Auto run.
4. Write down per mode: the `panel:` line (what was drawn: liquid, blur, tint or solid), and for UI and JS:
   fps, % slow (frames over 16.7 ms plus 1 ms wobble), worst frame. A 120 Hz iPhone shows about 120 fps.
5. Pass: UI about 60 fps or more with few slow frames on the Android. On Android, Auto blurs the floating panel
   live; if it drops frames and Tint does not, such surfaces use the tint (DESIGN glass rules). Record the
   numbers in `DECISIONS.md`.

## Iteration summaries

<!-- One short block per finished iteration, newest first:
### Iteration N (v0.N.0, YYYY-MM-DD)
- What was built (3–5 bullets)
- Review rounds at the end and what they fixed
- Anything left for later (with issue links)
-->

### Iteration 0 (v0.0.0, 2026-12-22)

- Monorepo, CI (lint, types, tests, e2e, secrets, audit, messages), design tokens, i18n with ckb/ar/en and
  RTL, the house app icon, and the component kit in both apps, light and dark
- Spikes on the simulators: glass (#31), 360° tour in a WebView (#32), free MapLibre map (#33), workspace
  builds (Spike D). Each passed up to three review rounds plus a strict final review
- Review rounds: one whole-repo review at the end; its fixes landed in `chore/i0-review-fixes` and two
  helper branches run beside it (docs and dependencies that disagreed, CI and security gaps, kit nits)
- Left for the end of Iteration 1: real-phone numbers for spikes A–C and the look approval on the phone;
  Renovate app install; the iOS location wording. LCP and bundle size in CI (#49)

## Things learned (gotchas)

- 2026-12-24: Pano2VR exports: pan grows to the left, our yaw to the right (yaw = −pan, tilt = pitch);
  tile folders `l_<n>` count levels from the smallest; every tile has the overlap pixels on all four sides,
  at the edges of the face too. Their nadir logo is covered by `--nadir <degrees>` (16 fits both sample tours).
- 2026-12-31: tours on the API (#101, `apps/api/src/modules/tours`): the rows are the draft, `tours.published`
  is what customers get. Migration 0010 removes the sample tours: run `pnpm db:seed` again after it. A write to
  a tour or import locks its house first, as media writes do. `describeStaffToursContract` runs on the samples
  and on the real API. The queue looks for stuck jobs once a minute at most (see `media-queues.test.ts`).
- 2027-01-01: a read of several queries whose answers must agree runs in `snapshot` of
  `createDrizzleTransactions`; plain `executor()` reads can see half of another write.
- 2026-12-31: `packages/pano2vr` is the one place that reads an export and stitches rooms: root entry for use
  cases, `/images` for pixels, `/testing` for a made-up export. The API renders room packs in a thread
  (`room-pack-runner.ts`): about 6 s a room on two fast cores, and up to 20 s expected on a small server.
  The largest room needs almost 800 MB, so the worker gets at least 1 GB. A constant imported into a loop
  over pixels is five times slower in Vitest (looked up each time): copy it to the file, as `projection.ts` does.
- 2027-01-01: to walk through an imported tour on a phone: `pnpm demo` (docs/DEMO.md). To check it beside your own
  local data, set `COMPOSE_PROJECT_NAME`, and remove that project's containers and volumes afterwards.
- 2027-01-01: Hermes has no `Array.prototype.toSorted`: the app crashed on start while every test passed. Copy the
  list and use `sort`. Tests of the app now run without it and the rest Hermes lacks (the list is in `jest.setup.ts`).
- 2027-01-01: under `node --watch` Node posts its own `watch:import` messages on a worker thread's channel, so a
  `message` handler must skip what is not ours, and must not throw: that ends the whole process.
- 2026-12-30: the panorama library shares one request per image across the page. A room opened right after
  its request was cancelled joins the cancelled one and never arrives, so `keepNewestLoad`
  (`packages/tour-viewer/src/steady-loading.ts`) asks once more (#89, seen in `next dev`, which mounts twice).
- 2026-12-24: sharp's `withExif` ignores `Orientation`; a test image turned by the camera needs
  `.withMetadata({ orientation })` (`apps/api/tests/support/test-images.ts`).
- 2026-12-25: never call storage (or anything on the network) inside `transactions.run`: Postgres ends a
  transaction that waits 30 s. The in-memory upload storage throws when a use case does it.
- 2026-12-24: pg-boss refuses to send to a queue that does not exist, so the API and the worker both run
  `ensureMediaQueues` at start. Media tests read a queue with `nextJob`
  (`tests/support/media-calls.ts`), which waits for the job and settles it, or the next test gets it.
- API integration test files share one database and run in parallel: never empty a whole table or prune with a date that other files' live rows can fall under. Scope deletes and checks to the file's own rows.

<!-- Facts that would save the next session time. Each line: date, what, where.
Example: 2026-12-28 — Expo X needs Y in app.config.ts, or the iOS build fails (apps/mobile/app.config.ts). -->

- 2026-12-20: typescript-eslint supports TypeScript below 6.1 only, so the repo stays on 6.0 (`catalog:` in
  `pnpm-workspace.yaml`) although 7 is out.
- 2026-12-20: pnpm stops on install scripts it does not know. Decide each one under `allowBuilds` in
  `pnpm-workspace.yaml`.
- 2026-12-20: built-in Kurdish formatting is odd ("US$ 120,000") and differs per device, so
  `packages/i18n` has its own words and order. iOS builds have no
  `Intl.PluralRules`, so plurals have their own rules too (`plural-form.ts`).
- 2026-12-20: iOS does not mirror the native tab bar after `forceRTL`. `app/(tabs)/_layout.tsx` sets the
  direction itself through `unstable_nativeProps`; check it again after each Expo upgrade.
- 2026-12-20: `md` tab icons crash Android without `expo-symbols`, and neither types nor iOS show it. Run the
  Maestro flows on both platforms before every mobile pull request.
- 2026-12-20: long emulator runs stall when the Mac sleeps. Prefix them with `caffeinate -i`.
- 2026-12-20: `app.config.ts` can import local TypeScript only with the `.ts` ending.
- 2026-12-20: neither platform mirrors direction icons after `forceRTL`. `Icon` does it (`DIRECTIONAL`).
- 2026-12-20: `BlurView` blurs on Android only with a `BlurTargetView`. Without one `Glass` shows its tint
  and the dark layer under text.
- 2026-12-20: reanimated needs its Jest resolver and `setUpTests()`, or component tests fail to load.
- 2026-12-20: after adding a route, run `CI=1 pnpm exec expo customize tsconfig.json` in `apps/mobile` to
  refresh the route types.
- 2026-12-20: light/dark following (`userInterfaceStyle`) is built into the native projects. After changing
  `app.config.ts`, run `expo prebuild` before building, or the old value stays.
- 2026-12-20: `pnpm start` leaves its `next-server` child running when stopped. Stop the process on the port,
  or the old build keeps serving pages whose CSS no longer exists.
- 2026-12-20: a client component must not import a feature `index.ts` that also exports a server component
  (the build fails on `server-only`). Shared client pieces go in `src/ui` or `src/lib`.
- 2026-12-20: on iOS the screens own the status bar. Its colour is set through the stack's `statusBarStyle`
  option (`app/_layout.tsx`); the `StatusBar` component and the default style miss an in-app switch.
- 2026-12-20: on iOS, screens use automatic scroll insets. Adding the top safe area by hand doubles it.
- 2026-12-20: Android builds need Java. Android Studio brings one: set `JAVA_HOME` to
  `/Applications/Android Studio.app/Contents/jbr/Contents/Home`.
- 2026-12-20: Homebrew's `maestro` is a different product. Install the testing tool from the
  `mobile-dev-inc/maestro` releases. Run flows on a release build, which has no developer menu.
- 2026-12-20: ESLint replaces rule options instead of merging them. A config that sets
  `no-restricted-syntax` must repeat the shared entries in `packages/config/eslint/restricted-syntax.js`.
- 2026-12-22: drizzle-kit puts quotes around `geography(Point, 4326)` as if it were a type name. Run
  `pnpm --filter @uplink/db generate`, never bare `drizzle-kit generate`: it unquotes them after.
- 2026-12-22: PostGIS is not a trusted extension: the first migration needs a superuser (fine in Docker).
  On the VPS, run migrations as the database owner with superuser, or create the extension once by hand.
- 2026-12-22: the official PostGIS image is amd64 only. Compose and the test helper ask for
  `linux/amd64`; Apple silicon runs it emulated. Keep its tag and digest the same in
  `infra/docker/postgres/Dockerfile` (our image, adds pgBackRest) and `packages/db/src/testing.ts` (a test
  checks).
- 2026-12-22: local services listen on 127.0.0.1 with uncommon ports (Postgres 55432, S3 59000, console
  59001, SMTP 51025, mail web 58025), because this Mac already runs Postgres on 5432. The API defaults
  to port 4000. To run a second copy, set `COMPOSE_PROJECT_NAME` and the `UPLINK_*_PORT` variables.
- 2026-12-22: Testcontainers only looks at `/var/run/docker.sock`. Without `DOCKER_HOST`, the db test
  helper asks the Docker CLI for its current context (Colima here) and sets it. Integration tests need
  Docker running; `pnpm --filter @uplink/api test:unit` runs without it.
- 2026-12-22: Hono 5: `c.req.json()` is `unknown`, adapters are separate packages, a thrown non-Error goes
  to `onError`. A middleware that answers must go through `c` (`c.body`, `c.json`), or headers set
  earlier (request id, security headers) are lost.
- 2026-12-23: a contracts enum change needs a database migration: run `pnpm --filter @uplink/db generate`.
  CI (`check:schema`) fails until the migration is committed. `pnpm db:migrate` and `pnpm db:seed` use
  `DATABASE_MIGRATION_URL` (the owner); the seed refuses NODE_ENV=production and any database not on this
  computer unless `SEED_SAMPLES=yes`.
- 2026-12-23: the API logs in as a member of the database's app role (`<database>_app`, so `uplink_app` for
  `uplink`), which owns nothing; only it and the owner may connect. Migrations must always run as the same
  owner, or the default grants in migration 0003 miss the new tables. Local Docker creates the
  `uplink_api` login only on a fresh volume (`infra/docker/postgres/roles.sql`): after pulling this
  change, reset with `pnpm db:down -v` then `pnpm db:up`.
- 2026-12-23: staging and production API logins: after the first migration of that database, as the owner
  run `CREATE ROLE uplink_api_<env> LOGIN PASSWORD '<from the server env file>' IN ROLE <database>_app;`
  (for example `uplink_api_staging` in `uplink_staging_app`). Logins are shared by every database on the
  server too, so each environment gets its own login and its own password, and is a member of its own app
  role only. The password goes into that server's `DATABASE_URL`, never into the repo.
  The owner needs `CREATEROLE` for migration 0003 to create the app role (PostgreSQL 16+ then gives it the
  admin option it needs for `IN ROLE`); otherwise a superuser creates `<database>_app NOLOGIN` first.
- 2026-12-23: after rebasing a branch with a new migration, delete it and run `generate` again: Drizzle
  applies migrations by the time in `_journal.json` and skips one older than the newest already applied,
  so a parallel branch's older migration would never run. Reset a local database with `pnpm db:down -v`.
- 2026-12-23: staff routes get the signed-in member from `resolveActor` in `createApp`
  (`src/shared/http/staff-auth.ts`). `main.ts` passes `noStaffSignIn` until staff sign-in lands, so every
  `/v1/staff/*` route answers 401 there; tests pass a resolver that builds the actor.
- 2026-12-23: `GET /v1/public/app-config` answers 503 until all five settings rows exist and at least one
  city on offer is ready; staff `GET /v1/staff/settings` answers 404 then. A new database gets them from the
  seed; production needs them written once (#76). The 503 is logged once per process, as a warning: the
  "logged once" mark lasts for the life of the process, so each restart logs it again.
- 2026-12-24: the dashboard serves the staff API same-origin (`app/v1/staff/[...path]/route.ts` →
  `src/lib/api-proxy.ts`) and calls the API at `API_PRIVATE_ORIGIN`; unset, it runs on samples and those
  routes answer 404. Locally, run the API with `TRUST_PROXY=1` and `DASHBOARD_ORIGIN` set to the
  dashboard's URL, or every staff call counts against the dashboard's own address and writes fail the
  Origin check. The proxy forwards `X-Forwarded-For` unchanged; never let Next or the API port be
  reached from outside.
- 2026-12-24: the auth library deleted every verification row its own clock called expired on each read;
  that is off now (`disableCleanup`), and the worker's prune does it. Integration test files share one
  database, so a file with a faked clock used to end other files' sign-ins at random.
- 2026-12-25: a query that loaded once keeps its `data` when a later refetch fails, with `isError` true. Show
  `ErrorState` only when `data === undefined`, or a window focus while offline wipes the screen and what
  was typed (`src/features/failed-refetch.test.tsx` checks every screen; add new ones there).
- 2026-12-25: Tailwind's own colours do not exist in our theme, so `bg-white` or `fill-black` silently does
  nothing (the two-factor QR code was black on dark). Look at a screenshot in both themes.
- 2026-12-24: production session cookies are `__Host-uplink.*`; only the known-device cookie is
  `__Secure-` (its path is `/v1/staff/auth`). Tests that read cookie names in production mode use those.
- 2026-12-23: a new exchange rate does not yet move `price_usd_cents` (#67). The audit entry
  `settings.update` with `usdToIqd` in its `after` is the record of the change for that job.
- 2026-12-23: API integration test files whose data no other file may touch (settings are one set per
  database) make their own database with `createScratchDatabase` (`@uplink/db/testing`, through
  `tests/support/route-database.ts`). Each costs one migration run, slow on Apple silicon (emulated).
- 2026-12-23: the error format's `details` (`z.json()`) loops forever in the OpenAPI generator. Route error
  answers use `errorContent()` (description only), never `apiErrorSchema`, or `/v1/docs` answers 500.
- 2026-12-23: `rateLimit()` must run before `idempotent()`: the rate limit store writes outside the
  request's transaction on purpose, so a request that is undone still counts.
- 2026-12-23: inside `idempotent()` the route runs in a transaction. To catch an expected error such as a
  unique key (23505) and go on, wrap that write in its own `transactions.run(...)` (a savepoint), or the
  failed statement aborts the whole transaction.
- 2026-12-23: adapters take `executor` from `createDrizzleTransactions(db)`, never the database itself, so
  they write on the open transaction. A new adapter that takes `db` directly would commit outside it.
- 2026-12-23: sample media keys start with `samples/`; the media URL presenter must serve them from
  `SAMPLE_MEDIA_ORIGIN` (contracts samples), never from R2.
- 2026-12-22: Drizzle's migrator runs all pending migrations in one transaction, so
  `CREATE INDEX CONCURRENTLY` (large tables, Iteration 7) needs its own path outside it. Migrations wait at
  most 5 s for a table lock (`lock_timeout`), then fail instead of stalling the API.
- 2026-12-22: Drizzle's `snake_case` setting splits digits (`title_i18n` → `title_i_18n`). Columns with a
  digit in the name get it written out (`localized('title_i18n')`, `integer('size_m2')`).
- 2026-12-22: a failed Drizzle query's message and stack contain its parameters. Log errors only through
  `describeError()` (`apps/api/src/shared/kernel/describe-error.ts`), never `error.message` of a query.
- 2026-12-22: list use cases take `viewScope(actor)` and pass it to the repository; photographers get only
  houses with their `photographer_id`.
- 2026-12-22: the migrate script takes a Postgres session lock, so two containers starting together do
  not both migrate. Drizzle tracks migrations by the time in `meta/_journal.json`: never edit a migration
  that has run anywhere; add a new one.
- 2026-12-21: a dashboard preference save that never answers leaves its loader running and blocks other
  choices until a reload (a server function call cannot be cancelled). Accepted for now.
- 2026-12-21: axe flags `aria-hidden-focus` behind an open Radix menu although focus is trapped in it. Only
  the menu scan turns that rule off (`e2e/a11y.spec.ts`); dialogs and sheets keep it.
- 2026-12-21: on iOS a half-done switch of the prebuilt React Native core (marker says Debug, binary is
  Release) breaks Debug links and launches. `expo prebuild --platform ios --clean` fixes it.
- 2026-12-21: a debug dev client opens Metro with
  `uplinkrealestate://expo-development-client/?url=http%3A%2F%2Flocalhost%3A<port>`. Android also needs
  `adb reverse tcp:<port> tcp:<port>`. Another Metro already on 8081 serves a different checkout: use a free port.
- 2026-12-21: app icons are drawn from `apps/mobile/assets/brand/mark-on-*.svg` and rendered to the PNGs next
  to them. Change the SVG, render again at the same sizes, then run `expo prebuild --clean`. The dashboard
  draws the same mark in `src/ui/house-mark.tsx` and `app/icon.svg`.
- 2026-12-22: a local `pnpm e2e` reuses any server already on its port, even another checkout's old build
  (every new page then gives 404). With several checkouts, run `env -u CI E2E_PORT=<free port> pnpm e2e`.
- 2026-12-23: a dashboard route ships the client code of everything its import reaches, so a feature `index.ts`
  that also exports another page's components puts them in this page's scripts. Each route imports only
  its own page: `@/features/houses` (list) and `houses/editor-pages`, `@/features/tours` (list) and
  `tours/tour-editor-page`, `auth/login-page` and `auth/login-code-page` (the auth index holds only the
  shared layout and metadata). `app/global-error.tsx` is in every page's scripts: keep its imports tiny.
- 2026-12-23: dashboard pages whose main content is data load it on the server (`getServerApi()` from
  `@/lib/server-api`) and pass it to the hook as first data, or LCP waits for the scripts. The browser gets
  only its own language's words (`TranslatorProvider` takes `words`); tests pass `words={messages.en}`.
- 2026-12-23: `pnpm perf:dashboard` builds the dashboard without the kit and measures sign-in, overview and
  houses on a throttled phone (`apps/dashboard/e2e/perf`, CI job "Dashboard speed"): median LCP under
  2.5 s and a JavaScript budget per page in `budgets.ts`. It never reuses a server; run it alone (other
  load slows the numbers) with `env -u CI E2E_PORT=<free port>`. A new main page goes into `PAGES`.
  `pnpm --filter @uplink/dashboard perf:api` does the same on the real API (needs Docker), with Areas.
- 2026-12-31: to empty a cached query, cancel its read first (`cancelQueries`, then `setState`): React Query
  puts the old data back when a read is stopped, also by a page that goes away (`useDropTakenListing`).
- 2026-12-31: a query whose first load failed is `isPending` again while it looks again. A page that shows
  a skeleton for `isPending` then loses its error, the Retry button and the keyboard's place; with a query
  that asks again by itself, check `data` and `errorUpdateCount` against its value when the page opened
  (`FilesMissing` in `upload-sections.tsx`).
- 2026-12-31: in the dashboard's browser code, import nothing by value from `@uplink/api-client/sample` or
  `@uplink/contracts/samples` outside `src/mocks/sample-adapter.ts`: one small helper puts all sample houses
  back in every page (25 KB). Photo addresses have their own entry, `@uplink/contracts/samples/photo-urls`.
  A staff method that moves to the API leaves `STILL_SAMPLES` in `src/mocks/real-staff.ts`. The speed check's
  sample run allows the houses list 26 KB more than the real one, for that script (`budgets.ts`).
- 2026-12-22: `src/ui` must not import `expo-router`: every Jest test that imports `@/ui` would then fail on
  an ES module. UI pieces take callbacks such as `onBack`; screens call the router.
- 2026-12-22: Next typed routes check only literal links. A link built in a function needs `as Route`
  (`src/features/houses/editor-tabs.ts`); a template literal written in `href` itself is checked.
- 2026-12-21: with `CI` set, the dashboard's Playwright only starts the existing `.next` build (CI builds in
  its own step). Locally, run `pnpm e2e` without `CI`, or the tests check a stale build.
- 2026-12-21: tour viewer page (`packages/tour-viewer/dist`) must be built before native builds:
  `pnpm viewer:team` in `apps/mobile` for debug and team builds (the `dev`, `ios`, `android` scripts do it),
  `pnpm viewer` (follows `EXPO_PUBLIC_SHOW_KIT`, store page without it) for EAS/CI/release. The EAS
  pre-install step must build the store page. Page modes, CSP and cleartext: see DECISIONS.
- 2026-12-21: tour gotchas, details in DECISIONS: write `WebView<object>` (strict types); the page needs
  the media host as `baseUrl` (no origin, no storage, no WebGL); `originWhitelist={['*']}` plus
  `isViewerPage`; viewer container stays `dir="ltr"`; PSV needs WebGL 2; use `useReduceMotion` from
  `src/lib`, not Reanimated's.
- 2026-12-21: tour spike test panoramas: `pnpm --filter @uplink/tour-viewer test-tour`, then `serve-test-tour`
  (port 8790 or `TEST_TOUR_PORT`; app reads `EXPO_PUBLIC_TOUR_SPIKE_URL`); on Android also
  `adb reverse tcp:8790 tcp:8790`. A real iPhone needs them on https first. Recovery test on Android:
  `adb shell su 0 kill` the app's `sandboxed_process` (record ends `u0a<id>i<n>`).
- 2026-12-21: open for later: measure the 830 KB page string's cold-start cost on the mid-range Android;
  after a reload the room opens at its start direction.
- 2026-12-23: tour screen checks for the real-phone run: the iOS motion prompt when the gyroscope is
  first turned on (it names the media host), gyroscope feel on both, and door taps on the sample rooms.
  The circular reveal from Walk inside comes with motion and haptics (#43).
- 2026-12-25: the dashboard preview and editor share the tour viewer's code and `src/markers.css` with the
  app's page. After changing the viewer, check the dashboard too (`e2e/tours.spec.ts`).
- 2026-12-29: in the tour page a tap on a door makes no DOM `click` (the viewer cancels the touch). Learn
  about room changes from the viewer (its `click`, `transitionOptions`, `node-changed`), never from the
  door element. The page tells the app with `sceneChanging`, then `sceneChanged` or `error`.
  `tests/fake-viewer.ts` runs the real tour and gyroscope plugins without WebGL.
- 2026-12-30: the tour library's own background is a white gradient, seen until the first room is drawn
  (2 s of white on a busy Android). `src/markers.css` makes it dark, and `sceneChanged` waits for the
  viewer's `render` after `node-changed`, so the app's loader stays until the room is drawn.
- 2026-12-31: a link that starts the app opens over Home (`unstable_settings.anchor` in `app/_layout.tsx`),
  or a sheet would fill the screen with no way out. Before the first launch is finished the router skips
  this with a warning in development. On a tour opened this way, Close goes to the house and Android Back
  goes Home.
- 2026-12-29: screens a link can open close with `leave(router, fallback)` (`src/lib/leave.ts`), and tell a
  missing thing from no internet with `readFailure` (`src/lib/read-failure.ts`). A house link opened
  before the first launch is finished is kept by `app/+native-intent.ts` and opens after the city step.
- 2026-12-23: the sample rooms are drawn by `packages/tour-viewer/scripts/sample-room-svg.ts`; run
  `pnpm --filter @uplink/tour-viewer sample-tour` after changing them or `SAMPLE_TOUR_LEVEL`. Previews land
  in `packages/tour-viewer/.sample-tour/`.
- 2026-12-23: a Jest test that renders `OfflineBanner` must mock `expo-network`'s `useNetworkState`
  (`src/features/tour/screens/tour-screen.test.tsx`).
- 2026-12-23: owner to review the Kurdish and Arabic tour words (`packages/i18n/src/messages/*/tour.ts`).
- 2026-12-21: OpenFreeMap tiles have no Sorani names (`name:ckb`). Kurdish map labels use the local `name`
  (usually Sorani in Slemani and Erbil), then `name:ar` (`packages/map-style/src/place-names.ts`).
- 2026-12-21: the map has no glyphs for the direction marks our formatters add. Map labels go through
  `mapLabel()` (`src/features/map/pin-features.ts`).
- 2026-12-21: MapLibre is native code with a config plugin: run `expo prebuild` before the next build.
- 2026-12-21: a Jest test that imports `@/ui` loads the gesture library, which then fails ("getUIRuntimeHolder is
  not supported"). Mock `react-native-gesture-handler` in that test (`src/features/map/city-map.test.tsx`).
- 2026-12-21: Testing Library 14's `render`, `rerender`, `act` and `fireEvent` are async: await them.
- 2026-12-21: do not use the map library's own user location: exact location is removed on Android. Use
  approximate location only. Its iOS purpose text is an owner item (see "Where we are").
- 2026-12-21: the Android app still declares approximate location (`ACCESS_COARSE_LOCATION`), from the map
  library. The store privacy form must say so.
- 2027-01-01: map labels swap ێ ڵ ڕ ە ڤ and ڵا for stand-in letters that only our glyph files draw right
  (`packages/map-style/src/kurdish-letters.ts`, why: DECISIONS). Use `createMapStyle` only with those files,
  or Urdu and Uyghur letters show. A new map label with Kurdish text of ours goes through `joinedLetters()`.
  Once MapLibre Native shapes right-to-left `font-faces` text (maplibre-native #4513), this can go.
- 2027-01-01: the app carries the glyph files (`map-glyphs.config.ts`): run `expo prebuild` before the next
  build, or the map fails to load. One unreadable glyph file leaves a tile undrawn on the phone, so the
  plugin writes an empty file for every range we do not ship. A name in another script (none around
  Slemani and Erbil today) shows blank there: add its range to `GLYPH_RANGES` and make the files again.
- 2026-12-21: map tiles come from `tiles.openfreemap.org` (the dashboard's map fonts too), which sees the
  phone's IP and the area viewed. The privacy policy and store privacy forms must list it (PLAN §10).
- 2026-12-21: pins drawn by the map are not reachable with a screen reader. The list view stays the accessible
  path.
- 2026-12-22: in the dashboard, `notFound()` in a page under `app/(shell)` answers 200, because its
  `loading.tsx` starts the stream first. For a real 404, stop the request before rendering (the `/kit`
  rewrite in `next.config.ts`).
- 2026-12-22: test flows cannot find map-drawn pins, and a screen point can land on a label. The map spike's
  team controls (`map-open-cluster`, `map-open-pin`) open them through the same code as a tap.
- 2026-12-22: `packages/api-client` keeps React as a dev copy pinned to the mobile app's exact version
  (`tests/react-version.test.ts`). Upgrade both together, or Metro loads two Reacts and every hook breaks.
- 2026-12-22: zod 4 refuses `.extend()` on a refined schema. Contracts keep the plain shape
  (`filterShape`, `submissionShape`) next to the refined schema for reuse.
- 2026-12-23: `expo-image-picker` and `expo-clipboard` are native modules and the picker has a config plugin
  (camera and microphone off): run `expo prebuild` before the next build.
- 2026-12-23: a Jest test that renders with `createQueryClient()` must `clear()` the client after each test,
  or cached queries keep timers and Jest reports a worker that did not exit (`submit-screen.test.tsx`).
- 2026-12-23: TanStack Query keeps a mutation's variables (a form's name and phone) in its cache. When the
  MMKV persister arrives (PLAN §3), set `shouldDehydrateMutation: () => false`, or they land on disk.
- 2026-12-23: the privacy page promises error reports hold no name or number. When Sentry is added, set
  `sendDefaultPii: false`, drop input breadcrumbs and scrub in `beforeSend`, or the page is wrong.
- 2026-12-23: the privacy page says our server does not keep the IP with requests. Iteration 2 must keep IPs
  out of request logs (Pino logs the remote address by default) and hold them in the rate-limit store only
  for the limit window.
- 2026-12-23: the form deletes the picker's cached photo copies when it is sent or cleared
  (`form-store.ts` `reset`). When uploads arrive, delete only after the upload has finished.
- 2026-12-22: a TanStack Query result only re-renders for the fields a test or screen reads. A test that
  waits on `data` must read it before acting (`tests/hooks.test.tsx`).
- 2026-12-23: MapLibre GL 6 looks for its worker next to its own file, which the bundler moves. The
  dashboard map calls `setWorkerUrl(new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url))`.
- 2026-12-23: dashboard component tests that render `@uplink/api-client` hooks need the React dedupe and the
  inlined react-query in `vitest.config.ts`, and a `ResizeObserver` stub when a form has Radix checkboxes.
- 2026-12-23: `tsc` skips type errors in every file while any file has a syntax error. With other work in
  the same tree, check again once it parses.
- 2026-12-23: the app's Kurdish and Arabic font has no arrows (←, →). Words in messages must not use them
  (`apps/mobile/fonts.test.ts`).
- 2026-12-23: every Maestro flow that starts fresh taps `کوردی`, then runs `e2e/parts/first-launch-ckb.yaml`
  (skips the intro, picks Slemani, waits for Home). New flows do the same.
- 2026-12-23: a mobile test that renders `UplinkApiProvider` must clear its query client after each test, or
  the cache's timers keep Jest open (`src/features/onboarding/tests/render.tsx`).
- 2026-12-23: router tests (`expo-router/testing-library`) work once Jest transforms `standard-navigation`
  (`package.json`). Example with the real root layout: `src/features/onboarding/tests/first-launch-order.test.tsx`.
- 2026-12-23: Maestro on iOS refuses `location: deny`; use `never` there and `deny` on Android
  (`e2e/parts/fresh-launch-no-location.yaml`). Android still shows its prompt on use: tap
  `permission_deny_button`. Parts hidden from screen readers are hidden from iOS queries too.
- 2026-12-23: run one Maestro flow at a time across both simulators; two runs at once break each other.
- 2026-12-23: in zsh, `for f in $LIST` does not split words; write the names in the loop itself.
- 2026-12-23: staff auth calls Better Auth through `auth.api.*` with `returnHeaders: true`, never its handler.
  Its built-in origin check only runs on real requests, so `requireOrigin` in `app.ts` is the CSRF guard.
- 2026-12-23: reset and invite links are our own `reset-password:<token>` verification rows; Better Auth's
  `resetPassword` spends them. It also makes the password account when there is none, which is how invites work.
- 2026-12-23: Better Auth's backup code check compares stored codes as strings, so our storage hook hashes
  the codes on the way in and the gateway hashes what the user typed before checking.
- 2026-12-23: the worker loads the same env, so it needs `AUTH_SECRET` too.
- 2026-12-23: auth integration tests give each browser its own `X-Test-Ip`, or the per-address lockout leaks
  between tests (`tests/support/staff-browser.ts`). Each auth test file has its own members (an email
  prefix, `tests/support/staff-auth-app.ts`); only `staff-auth-owner.test.ts` makes owners, because the
  files share one database and the first-owner script refuses once one exists.
- 2026-12-23: an authenticator code works once, so tests that sign in again step a fake `Date` by 30 s
  for each new code (`vi.useFakeTimers({ toFake: ['Date'] })`), never reuse one.
- 2026-12-23: the two-factor challenge cookie is `<id>.<signature>`, URL-encoded; the id is the library's
  verification row, whose value is the staff id. Decode it before using it.
- 2026-12-23: a full staff sign-in sets `uplink.known_device` (path `/v1/staff/auth`); wrong passwords from
  it count apart from the email's and the address's limits, so a stranger cannot pause the member's
  own browsers. The integration browser keeps it after sign-out on purpose. A reset, a password change
  and a new phone return a fresh one; routes must send the cookies the use case returns.
- 2026-12-24: rate-limit subjects for an address always go through `addressSubject` (IPv6 by /64).
- 2026-12-24: every `/v1/staff/*` route outside `/v1/staff/auth` and `/v1/staff/team` gets its actor from
  `requireStaff` with the auth module's `createResolveActor`; those two check the session themselves.
  The staff auth migration is `0005_staff_auth` (main's 0004 is the area archive).
- 2026-12-24: `POST /v1/staff/team/{id}/password-link` (owner's "send a set-password link") is in the API
  and `StaffApi.sendPasswordLink`; its dashboard button waits for the team screen (#77) or the HTTP
  adapter task.
- 2026-12-23: production needs Caddy to overwrite `X-Forwarded-For` with the client address (behind
  Cloudflare: `trusted_proxies` with its ranges, client from `CF-Connecting-IP`) and `TRUST_PROXY=1`;
  otherwise every sign-in write answers `CLIENT_ADDRESS_UNKNOWN`.
- 2026-12-23: never run Prettier on `packages/db/migrations`: it is ignored on purpose (drizzle-kit writes
  it), and formatting it rewrites old snapshots, which must never change.
- 2026-12-24: on Android a tab screen already ends above the tab bar, but a screen pushed over the tabs
  runs under the gesture bar: pad its scroll content with the bottom inset (`FormScroll isOverTabs`).
  Maestro counts a button under that bar as visible and its tap goes to the system: scroll once more.
- 2026-12-24: iOS minimizes the tab bar after a scroll down and keeps it small on the next tab. In flows,
  scroll back to the top, or tap the small bar by its symbol id (`{ id: house }`), before tapping a tab.
- 2026-12-24: in an iOS form sheet, react-native-screens sizes the first scroll view itself. It leaves room
  only for one view in front of it: a header that has only layout styles gets flattened into its children
  and the scroll view then covers it. Wrap the header in `<View collapsable={false}>`
  (`features/search/screens/search-sheet.tsx`); anything after the scroll view lies over its end.
- 2026-12-24: on Android, Maestro's `scrollUntilVisible` swipes from the middle and stalls when that lands
  on a text field. The kit uses `e2e/parts/kit-scroll-to.yaml`, which swipes along the edge. Its last extra
  swipe runs on Android only: iOS keeps scrolling after a swipe and would carry the entry off the top.
- 2026-12-24: after merging main, run `pnpm install --frozen-lockfile`; a merged `pnpm-lock.yaml` can point
  at an entry that no longer exists.
- 2026-12-23: each app types its words on its own (`apps/*/i18next.d.ts`). A dashboard screen that needs a
  shared group (`units`, `cities`, …) adds it to `SharedWithDashboard` in `packages/i18n/src/messages/index.ts`.
  If TS2589 comes back on a `t()` call with `count`, use a `keyPrefix` `t` (`features/auth/code-form.tsx`).
- 2026-12-23: a Radix Select or Switch inside a dashboard `Table` needs a `relative` wrapper, or its
  hidden native control escapes the scroll box and widens the phone page (`features/team/member-row.tsx`).
- 2026-12-23: dashboard Playwright: `setUpSample`/`setSampleFailure` switch the sample latency and errors;
  sample panoramas are served by `page.route` from `e2e/fixtures` (WebGL works headless); moving by link
  keeps sample data, a reload starts it over; `type="email"` inputs drop typed spaces.

- 2026-12-23: Jest loads FlashList only with `@shopify/flash-list` in `transformIgnorePatterns` and its
  `jestSetup` in `jest.setup.ts` (both in `apps/mobile`).
- 2026-12-23: a test that imports a feature's `index.ts` loads its screens. Mock `expo-router`, the gesture
  library, `@/features/map` and `expo-network` with the helpers in `src/features/search/tests/mocks.tsx`, and
  import that file before the feature.
- 2026-12-23: the sample API checks its failure switch after its latency timer. Wait for the error on screen
  before turning the failure off, or the call succeeds.
- 2026-12-24: `pnpm db:up` builds `uplink-postgres:local` and runs `stanza-create` (a no-op once done). It fails
  with "do not match the database" when only one of the Postgres and MinIO volumes was reset: reset both
  with `pnpm db:down -v`. pgBackRest commands run as `postgres` in the container (`exec -u postgres`); root
  is refused.
- 2026-12-30: the Postgres container needs `init: true`. pgBackRest's background push passes to process 1;
  when that was Postgres, a failed push made it restart the whole database every 10 seconds for as long as the
  storage was unreachable. Any new compose file with our Postgres image needs it too.
- 2026-12-24: pgBackRest talks to S3 over HTTPS only; locally it goes through `s3-tls` (Caddy, port 9443
  inside Docker), never straight to MinIO. Backups are encrypted, so the MinIO console shows only noise.
- 2026-12-24: `pnpm db:restore-test` needs `pnpm db:backup` first and a migrated live database (it compares
  with the code's migrations). Its throwaway container is `uplink-restore-test-<hex>` with the label
  `uplink.restore-test=1`; it goes at the end, on failure and on Ctrl-C, and a run first removes any
  left over (stopped ones, or running ones older than 10 minutes). One run at a time. While it counts rows it holds share locks, so every write waits (up to
  a few seconds on a small database): never run it against production as it is.
- 2026-12-24: on a server the restore test needs Node 24 and the repo's dependencies. Check out the tag
  that is deployed first (`git checkout v0.N.0`), or it compares with another set of migrations. Then
  `corepack enable && pnpm install --frozen-lockfile --filter @uplink/db...`, then
  `UPLINK_COMPOSE_FILE=infra/staging/compose.yml RESTORE_TEST_MAX_AGE_HOURS=26 pnpm db:restore-test`
  (fails when the newest backup is over 26 hours old).
- 2026-12-24: Colima shares only the home folder with containers; a bind mount from `/tmp` fails with "not a
  directory".

- 2026-12-23: a Jest test with its own `QueryClient` must set `gcTime: Infinity` for queries and mutations,
  or the 5-minute clean-up timers keep Jest from exiting. Screens with `OfflineBanner` need `expo-network`
  mocked (`src/features/listing/house-screen.test.tsx`).
- 2026-12-23: on iOS a form sheet sits above the app's toasts, so a toast from a sheet is never seen. Sheets
  show problems on a line inside (`useContactActions(code, 'inline')`).
- 2026-12-31: `react-native-screens` is patched (`patches/`, see `DECISIONS.md`): without it a contact link that
  starts the app on Android leaves the sheet under the screen's edge. The end of `e2e/house.yaml` checks it.
  After adding or changing a patch of a native package, delete `apps/mobile/android/build/generated/autolinking`
  before a local Android build: Gradle keeps the old package's path there and quietly builds without the patch.
  Its log must show `:react-native-screens:compileReleaseKotlin` without `UP-TO-DATE`.
- 2026-12-29: on iOS a sheet over a `fullScreenModal` screen is missing from the accessibility tree, so
  VoiceOver cannot reach it. The tour is a normal screen for that reason. It shows its own short messages
  (`use-tour-note.ts`), since toasts follow the phone's mode and the tour is always dark.
- 2026-12-30: on iOS in right-to-left, a paged sideways list opened a second time can start away from its
  first item and look empty. Photo lists set their place themselves (`useStartPosition`); rows that snap by
  card do not have it.
- 2026-12-23: `expo-clipboard` is native: run `expo prebuild` before the next build.

- 2026-12-25: a failed background read leaves TanStack Query with `isError` true and the old `data`. Show the
  error state only when there is no `data` (or the thing is gone), or a loaded screen vanishes on weak internet.
  `apps/mobile/src/features/failed-refetch.test.tsx` checks every screen of the app; add new ones there.
- 2026-12-30: the app reads old data again when it comes back to the front or online
  (`src/lib/refresh-with-the-phone.ts`). So a pull loader uses `usePullToRefresh`, never `isRefetching`, and
  the app's queries use `networkMode: 'always'`, or offline screens would load forever and show no error.
- 2026-12-25: `gcTime: Infinity` in a test client must cover `mutations` too. Their 5-minute timer keeps
  `jest --runInBand` open.
- 2026-12-25: Maestro in iOS sheets: `hideKeyboard` is a swipe that can close the sheet, and a tap on a field
  under a half-height sheet's edge closes it. Swipe the sheet up first and close the keyboard with
  `pressKey: Enter` or a tap beside the fields (`e2e/house.yaml`).

- 2026-12-29: on iOS, measuring a view inside a sideways list in right-to-left gives a wrong x: the scroll
  state is mirrored and the layout is not. Work the x out from the row (`src/features/home/row-motion.ts`) and
  use measuring only for places inside a cell. Scroll events are right: from the left edge on both platforms.
- 2026-12-29: no scroll event comes before the first scroll, so in right-to-left a sideways list's offset must
  start at its longest value, not 0 (`card-row.tsx`).

- 2026-12-29: the 360° viewer points at the next room as soon as its load starts, so a movement while a slow
  room loads can fetch that room's tiles for the room still on screen (library behaviour, 5.15.1, read in its
  code and not seen on a phone). Move the view from our code only during the crossfade, when it loads no tiles.
- 2026-12-29: `viewer.animate()` stops following the phone. Our own movements use `zoom()` in animation frames.

## Parallel screen work (Iteration 1)

- **One feature per branch touches only its own feature folder and its own message files** (all three
  languages). Shared pieces (`src/ui`, `src/lib`, `common.ts`, the root layouts) change in their own small
  pull request first, so parallel branches do not collide.
- **Words:** `packages/i18n/src/messages/<locale>/<feature>.ts`, composed in `<locale>/index.ts`. Kurdish is
  the source; `ar` and `en` files are type-checked against it (`LocaleMessages`: same keys, Arabic gets all
  six plural forms). Two files with the same namespace stop the app at start (`compose.ts`).
  | File                                                                                                    | Namespaces                                                                                                              |
  | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
  | `common`                                                                                                | app, tabs, actions, states, types, deal, status, price, card, cities, range, phone, units                               |
  | `onboarding`                                                                                            | language, intro, cityPicker                                                                                             |
  | `home`, `search`, `listing`, `tour`, `contact`, `saved`, `submit`                                       | the namespace of the same name                                                                                          |
  | `map`                                                                                                   | map (only words customers see)                                                                                          |
  | `settings`                                                                                              | appearance, settings, legal (About, Privacy, Terms)                                                                     |
  | `update`                                                                                                | updateRequired                                                                                                          |
  | `dashboard-shell`                                                                                       | dashboard (nav, account, not found, kit samples)                                                                        |
  | `dashboard-<feature>`                                                                                   | `dashboard<Feature>`: auth, overview, houses, tours, submissions, leads, home-sections, areas, team, activity           |
  | A new feature file is added to all three `index.ts` files in one small pull request before work starts. |
  | File                                                                                                    | Namespaces                                                                                                              |
  | ---                                                                                                     | ---                                                                                                                     |
  | `common`                                                                                                | app, tabs, actions, states, types, deal, status, price, card, cities, range, phone, units                               |
  | `onboarding`                                                                                            | language, intro, cityPicker                                                                                             |
  | `home`, `search`, `listing`, `tour`, `contact`, `saved`, `submit`                                       | the namespace of the same name                                                                                          |
  | `map`                                                                                                   | map (only words customers see)                                                                                          |
  | `settings`                                                                                              | appearance, settings                                                                                                    |
  | `update`                                                                                                | updateRequired                                                                                                          |
  | `dashboard-shell`                                                                                       | dashboard (nav, account, not found, kit samples)                                                                        |
  | `dashboard-<feature>`                                                                                   | `dashboard<Feature>`: auth, overview, houses, tours, submissions, leads, home-sections, areas, team, settings, activity |
  | A new feature file is added to all three `index.ts` files in one small pull request before work starts. |
- **Mobile:** routes in `apps/mobile/app` re-export a screen from `src/features/<feature>/screens/`. Routes:
  `language`, `intro`, `city`, tabs `(tabs)/index|saved|submit|settings`, `search` (sheet), `results`,
  `house/[code]`, `house/[code]/tour` (full screen), `contact` (sheet, optional `code`),
  `submission/[reference]`, `about`, `privacy`, `terms`, `update-required`; kit routes stay behind the kit
  gate.
  First launch (`app/_layout.tsx`): language → intro once → city once → app, from `useFirstLaunchStep()`
  (MMKV keys `locale`, `introSeen`, `cityId`). A build below `minSupportedVersion` sees only
  `update-required`. Home reads the city with `useCurrentCity()` and drops `CitySwitcher` next to its title (it
  opens the `city-sheet` route); Settings changes the city through `/city`. All from `@/features/onboarding`.
- **Dashboard:** pages in `apps/dashboard/app` render a page from `src/features/<feature>/`. Sign-in is in
  `(auth)` (`/login`, `/login/code`); everything else in `(shell)`: `/overview`, `/houses`,
  `/houses/[code]` plus `/prices|location|photos|tour|translations|history` (tab pages in the editor
  layout), `/tours`, `/tours/[code]`, `/submissions`, `/leads`, `/home-sections`, `/areas`, `/team`,
  `/activity`, `/settings`. Placeholders use `ComingSoon` from `src/ui`. `/` opens the overview.
  `e2e/pages.spec.ts` opens every page: add new pages there.

## Conventions agreed during the work

<!-- Small decisions not big enough for DECISIONS.md: naming, folder patterns, test helpers. -->

- Dashboard uploads: `send-file.ts` talks to the API and storage, `upload-queue.ts` (Uppy core, loaded with
  the first file) keeps the list, the turns and the retries, the hooks and rows only show them. A signed
  link never leaves `packages/api-client`: `sendUploadPart` and `readDocument` use it there, and errors never
  name it
- A write whose answer takes its own row off the page: use `mutateAsync(...).then(...)`, not callbacks of
  `mutate` (React Query drops those once the row is gone), and move the focus with `lib/focus-near.ts`
- `useLeaveGuard` may be used several times on one page: `use-leave-guard.ts` keeps them in one set and asks
  once. `setHistoryGuard` still has a single slot, so nothing else may call it
- Dashboard tour import: `features/tour-import`. `export-folder.ts` finds `pano.xml` and hands out files by path,
  `rooms-to-send.ts` checks that every file the API asked for is there before anything goes up,
  `room-sender.ts` packs and sends two rooms at a time with `lib/uploads/send-file.ts`. Going on after a
  reload is picking the same folder: the API answers the running import for the same text. Browser tests
  write a made-up folder with `e2e/tour-folder.ts`. The proxy's larger body limits
  (`lib/api-proxy-body.ts`) must match `TOUR_BODIES` in the API
- Media rule codes: `not_uploading` means the API has the whole file; `upload_expired` means an upload over an
  hour old, which has to start again. The dashboard proxy waits 85 s for `…/complete`, 30 s for the rest
- `e2e:api` uses three ports from `E2E_PORT`: dashboard, API, storage. The storage is MinIO behind https
  (`apps/api/tests/e2e/storage.ts`, a certificate made for each run with `openssl`), as production takes no
  http media address. Photos come from `storage.localhost`: the contracts refuse an https photo on a bare IP
- CI actions are pinned to a commit hash with the version in a comment. New CI jobs must also be added
  to the required checks in the `main` branch protection.
- Merge with `gh pr merge --squash --author-email "$(git config user.email)"`, so the owner's private
  email never lands in the public history.
- Tokens are edited in `packages/design-tokens/src`; `theme.css` is generated from them (`pnpm --filter
@uplink/design-tokens generate`) and a test fails when it is stale. The theme clears Tailwind's default
  colors, fonts, text sizes, radii and shadows, so only brand classes exist.
- Imports between TypeScript files in a package use the `.ts` extension, so Node can run them directly.
- Money amounts are cents for USD and whole dinars for IQD (fils are not used).
- Kurdish and Arabic copy is casual and natural, written fresh and not translated word for word.
- Values such as prices and phone numbers come out of the formatters already wrapped in direction marks.
- Only Vazirmatn has Kurdish and Arabic letters. Text in another language than the app's, such as a
  language name, passes `language` to `AppText` so it gets the right font.
- Fonts are built into the app (`apps/mobile/fonts.config.ts`). Changing them needs a new native build.
- Mobile kit screen: Settings → Kit, in dev builds and builds made with `EXPO_PUBLIC_SHOW_KIT=1`. Store
  builds must not set it. `e2e/kit.yaml` walks through it in all three languages.
- `GlassModeProvider` (`src/ui/glass-mode.tsx`) forces one glass path for the screens under it. Only the
  glass spike screen uses it; the app runs on the default, `auto`.
- Mobile colors come from `useTheme()` or `createStyles(({ color }) => …)` in `src/lib/theme`, never from
  `themes.dark` directly: both modes must work. `e2e/appearance.yaml` checks the switch.
- In CSS, dark is the default and `data-theme="light"` on `<html>` turns on light.
- Dashboard: the kit is at `/kit` in development and in builds with `NEXT_PUBLIC_SHOW_KIT=1`. `pnpm e2e` builds
  it and runs Playwright at 1440 px and 390 px, with an accessibility scan in every language and theme, then
  builds again without the kit (`playwright.store.config.ts`) and checks `/kit` is a 404.
- PR screenshots live on the remote `screenshots` branch.
- Each app lists the env variables it reads in its `.env.example` (names only). Add a line when code reads a
  new one.
- Dashboard: language and theme live in the `locale` and `theme` cookies; the server functions in
  `src/lib/save-preferences.ts` check every value.
- Prices come ready from the API (`Price` in `src/ui/price.ts`), savings included. The app never works
  them out.
- Mobile: all text goes through `AppText`, and every language change goes through `changeLocale`.
- Shared packages export TypeScript source (`./src/index.ts`); only apps have a build step.
- Shared tool versions live in the pnpm catalog. Each package has its own `eslint.config.mjs` that
  picks rule sets from `@uplink/config/eslint`.
- App features import each other only through the feature's `index.ts`.
- Spike screens live in `src/features/<name>-spike` (glass, tour, map); product features never import them.
- Words only the team sees (kit, spikes) are English constants next to their screen, shown with
  `language="en"`, never in `packages/i18n`. Everything a customer or staff member sees is translated.
- One frame meter: `src/lib/frame-stats.ts` (slow = over 16.7 ms plus 1 ms wobble). The spikes' hooks only
  collect the frame times of their own thread.
- The GitHub repo is public. Commits use the owner's GitHub no-reply email.
- Contact phone, WhatsApp and email are the same as the Uplink website (`src/content/site.ts` in the
  `uplink-studio` repo). They go in the `settings` table, never in code or docs.
- API: one module per feature in `apps/api/src/modules/<name>/{domain,application,infrastructure,interface}`.
  Shared code in `src/shared/{kernel,http,infrastructure}`; wiring only in `src/main.ts`, `src/worker.ts`,
  `src/wiring.ts` and `src/app.ts` (the HTTP app, so tests can build it). Use cases call `ensureCan(actor, action, …)`
  first and record staff writes through the audit trail, with an adapter bound to the same transaction.
- Listings: the update writes only over the version read and never the photos, tour or agreement; the
  `media_bumps_listing_version` trigger bumps `listings.version` and `updated_at` on media changes reads
  can see (ready files; so seeded houses start above version 1); the tours module bumps it through the guarded update;
  `photoIds` are ready photos only. Use cases read the house, then take `FOR SHARE` on its area row before
  they write. Derived columns come from `listingRowOf`. A code number lost to an undone save leaves a gap,
  which is fine. Use case tests run on `InMemoryListingStore`; Postgres tests use
  `tests/support/listing-database.ts` (a scratch database per file, own rows per test). The owner and
  notes reach only `listing.viewPrivate` roles (Owner, Admin, Agent), so `StaffListing.owner` is optional.
  Photo URLs: `samples/` keys go to the sample host, others to `MEDIA_PUBLIC_ORIGIN` (MinIO's bucket
  address locally, so it may have a path). Both modules use `shared/http/media-url.ts`.
- The house calls have a contract suite in `@uplink/api-client/testing` (`listings-contract.ts`). The
  sample adapter and the HTTP adapter run it, the latter also against the real API on Postgres.
- Public house reads have their own port, adapter (`drizzle-public-houses.ts`) and presenters, and never select
  the owner, notes, staff ids or the exact point; the map box compares only `public_location`. Every new
  `/v1/public/*` route must be added to `ENDPOINTS` in `public-private-fields.test.ts`, or that test fails.
- `public-listings-samples.test.ts` sends the same searches to the API on seeded Postgres and to the sample
  adapter and expects the same answers. Change both sides together.
- Public queries must repeat the partial indexes' condition word for word (`PUBLIC` in the listings schema),
  written in and not as parameters. Areas are left joins and the photo check is a scalar subquery on purpose:
  with inner joins or `exists` Postgres sorted the whole city (`public-listings-plans.test.ts`, 5,000 houses).
- Photo and tour URLs share one rule (`packages/contracts/src/shared/media-url.ts`): https, and plain http only
  on this computer (`localhost`, `127.0.0.1`, `10.0.2.2` for the Android emulator) or at a private network
  address (`192.168.…`, `10.…`, `172.16–31.…`), so uploads on the local stack show, also on a phone. Production still refuses to start unless `MEDIA_PUBLIC_ORIGIN` is https.
- Place refusals name their rule in `details.rule` (`submissionPlaceRuleCodes` in contracts: `area_missing`,
  `area_archived`, `area_not_in_city`, `city_not_offered`); the app's submit flow sends the owner back to
  the area on any of them, and on `NOT_FOUND` from older servers (`features/submit/place-refusal.ts`).
- The dashboard's publish problem words for `title`, `price` and `area_archived` (`dashboard-houses.ts`,
  ckb and ar) are drafts for the owner to check.
- API tests: unit tests next to the code (`*.test.ts`, in-memory adapters in `tests/support`),
  integration tests in `apps/api/tests/integration` against the Testcontainers database.
- Map: one style built from the theme palette (`createMapStyle`), so it follows light and dark. It is
  `packages/map-style`, shared with the dashboard. City centres and bounds come from the app config; the
  map spike keeps its own cities and made-up pins (`src/features/map-spike`).
- Screens get data only from the hooks in `@uplink/api-client` (`useHome`, `useSearchListings`,
  `useListing`, `useStaffListings`, …), never from samples or `fetch`. Each app passes its API once at the
  root (`src/mocks` in Iteration 1). Only `src/mocks` may import `@uplink/api-client/sample` or
  `@uplink/contracts/samples`; a lint rule checks it.
- Use `createSampleApi({ latencyMs, failure })` (or `api.controls`) to see loading and error states. Its writes
  live in memory and are lost on reload.
- Errors reach screens as `UplinkApiError` with a `code` from `apiErrorCodeSchema`; screens choose words by code.
  Public writes pass an idempotency key from `createIdempotencyKey()`, made once per form send.
- Words in contracts follow PLAN: deal `sale`/`rent`, payment `cash`/`installments`, rent period
  `monthly`/`yearly`, price terms `cash`/`installments`/`rent`. The i18n key `deal.buy` is the word for `sale`.
- Sample photos point at `samples.uplink.invalid`; the mobile app shows them through `photoSource()`
  (`src/lib/photo-source.ts`). Sample tours open with no server: their rooms are bundled
  (`src/mocks/sample-tour-files.ts`) and handed to the viewer page as `localFile` commands
  (`src/lib/tour-files.ts`, DECISIONS 2026-12-23). Only `app/_layout.tsx` imports `src/mocks` (API and
  pictures): Iteration 5 swaps the API there, drops `provideBundledMedia` and deletes the folder.
  `assets/samples` stays until the intro and the kit have other pictures.
- Saved houses live in MMKV (`saved-houses`, `{ code, savedAt }`, newest first). Every heart on a card uses
  `useSaved()` from `@/features/saved`; cards from the API become `ListingCard` data with
  `toListingCardData()` (`src/ui`). Feature names are `listing.features.<code>` words.
- Forms show a field's problem only after the step was tried (Next or Send), from the contract schema, with
  words chosen per field (`src/features/submit/submission-form.ts`). `PhoneField` takes an `error` for that;
  `useIsOffline` comes from `src/ui`.
- A choice that restarts the app (`needsRestartFor` in `src/lib/locale`) asks first when it would lose a
  half-filled form; `LanguageList` awaits its `confirm` prop for it (`ask-before-language-change.ts`).
- Dashboard sign-in on samples uses `createSampleStaffAuth` (`SAMPLE_STAFF_AUTH` in `packages/api-client`):
  `team.sample@example.com` (has two-factor) or `setup.sample@example.com` (an owner who must set it up),
  `sample-password`, code `123456`, backup code `SAMPL-00001`, reset token in `SAMPLE_STAFF_AUTH`. Five
  wrong passwords pause it for 15 minutes. Both adapters pass `@uplink/api-client/testing`'s suites.
- Dashboard houses table keeps its filters and sort in the URL (`table-query.ts`), the page in local state;
  a neighbourhood filter counts only with a city.
- Dashboard house editor: each tab is a `FormSlice` (`toValues`, `toWrite`) checked against
  `listingWriteSchema` by one resolver (`editor/form/listing-resolver.ts`). A save sends the version the
  fields were read from, never the latest fetched one; a newer house is taken only when the tab's own part
  is unchanged, else the conflict box shows. Rule codes in issue `params.problem` pick the words.
- Dashboard new house page: one form per editor tab (`src/features/houses/new`), the same `*Fields` and
  `FormSlice`s, checked with `outside: 'ignored'` and sent as one draft. `use-adding-house.ts` adds it
  once: while an answer is lost, the fields are off and only the same house goes again with the same key; a
  refusal switches them on and drops the key (the API keeps a refusal for its key for a day). It notes who
  is signed in when it sends, and never sends again as another member or after 23 hours, as the API then no
  longer knows the key. In those cases, after a `FORBIDDEN` or after three failed tries the page asks to look
  in the Houses table and offers to start over with a new key.
- Photographers see only the houses given to them. Owner, Admin and Agent give a house at the top of the
  editor's Details tab, saved at once (`PUT /v1/staff/listings/{id}/photographer`, versioned, #116). The names
  come from `GET .../{id}/photographers`, never from the team list, which has emails. The samples follow the
  same rules for houses, photos and tours (their overview keeps the team's inbox numbers) and start with no
  house given; `createSampleApi().actingAs(role)` is the same data as another role sees it. A page drops a house
  and its files only when the API itself refuses the house (`isRefusedByApi`) to a photographer; a refused file or
  list of files makes it read the house again, which tells. Anyone
  else keeps the page and what they typed. A save puts its answer in the cache with `keepAnswer`, which
  first cancels a read under way, so old values cannot come back into a saved form. The dashboard's "Act as" switch changes only the screens.
- A refused house names its rules (`refusalReasonsOf`); the words are in `dashboardHouses.errors`. A view-only
  role sees the tabs switched off, and `roleMayMoveTo` hides status steps the role may not take.
- With the API on, the dashboard still shows samples for submissions, leads, home sections, overview,
  team and the activity log, so sample links between them and real houses do not match. A real house's
  History tab lists only price changes until the log has a route.
- `pnpm --filter @uplink/dashboard e2e:api` runs on a database seeded with the samples (`serve.ts`), in one
  test: house steps are in `e2e/api/houses-flow.ts`, files in `uploads-flow.ts`, the tour in `tour-flow.ts`.
- Dashboard chart bars mix the accent 80/20 toward purple (`src/features/overview`).
- Product rules from the owner (details in PLAN §9 and DESIGN): one city at a time from the customer's
  location, types are house, apartment and farm, light and dark mode, and every state on every screen.
- Dashboard roles: `useCan(action)` (`src/lib/staff-role.tsx`) hides what a role may not do; the account
  menu has "Act as (sample)" to switch roles until real sign-in. The API use cases still decide.
- Dashboard pages with edits to lose call `useLeaveGuard(hasChanges)` (`src/lib/use-leave-guard.ts`): it asks
  on links, Back, Forward, reload and close (`instrumentation-client.ts` must stay, it puts our `popstate`
  listener before the router's). It does not see `router.push`; ask before calling that.
- A form inside a dashboard `Sheet`: the sheet takes `hasChanges`, the form reports it with `useReportChanges`.
  It also calls `useHoldSheet(isSaving)`, so the sheet cannot be closed before the save has answered.
- A staff write shows its answer in the cache (`keepAnswer`, `showAnswer`) and reads the lists again without
  waiting for them; all of them fail at once offline. A new write goes through `useStaffWrite` or `useListingWrite`;
  files through `useFileArrived` and its neighbours (`staff-media-hooks.ts`), so a slow list never holds up an upload.
- Dashboard pages still on samples beside the real API are listed, with their calls, in `STILL_SAMPLES` (`src/mocks/real-staff.ts`):
  they show the sample note, and `useIsSampleSection` switches off steps that need real data. When a page's
  calls move to the API, take it out of that list, or it still says it is made up.
- Dashboard forms on a versioned record keep the version they were read from and show `ReloadNote` (`src/ui`)
  on a conflict; what was typed stays until Reload (house, company settings, area and
  home section editors, lead notes). When the note goes, it hands the keyboard to the first field of its form or `data-reload-scope` part.
- The house and tour editors stay open for typing while a save runs: later edits stay as new changes on top
  of what was saved. The settings, area and home section forms switch their fields off instead.
- A refused write names its rule in `details.rule`. The codes are in contracts (`areaRuleCodes`,
  `settingsRuleCodes`), `refusedRuleOf` reads them and the words are in `dashboardAreas.rules` and
  `dashboardSettings.rules`.
- Dashboard content policy (#48): built in `src/lib/content-security-policy.ts`, sent by `proxy.ts` with a nonce
  per request. A new outside host goes there by name, with its reason in DECISIONS. A library that adds a style
  sheet needs `getNonce()` from `get-nonce` (set in `instrumentation-client.ts`); no nonce prop from the server,
  as its later answers carry another nonce. After a `sonner` update a unit test may give a new hash to paste.
  With the API, the dashboard needs `MEDIA_PUBLIC_ORIGIN` and `S3_ENDPOINT` too, the API's own values.
- Dashboard Playwright specs import `test` from `e2e/test.ts`: it fails a test on any breach of the policy.
- Dashboard Playwright: `window.uplinkSampleStaff` is the page's own sample API, for saving as someone else
  while the page is open. It goes out with the other sample switches.
- Dashboard writes send the version read, one change at a time (controls wait while a save runs), and
  explain a conflict through `writeErrorOf` (`src/lib/write-error.ts`); after a conflict the list is
  read again. The activity log stores money as `"<smallest unit> <currency>"`. A new field in the log needs its
  words in `dashboardActivity.fields` and `change-words.ts`, and its write in `recorded-fields.test.ts`.
- The dashboard finds a house by its code through `useHouseByCode` (`src/lib`): looking, found, missing or
  failed. Where a field handles Enter itself (`manual-houses.tsx`), ignore Enter while
  it looks; in a real form the busy `Button` stops the send.
- The "Act as (sample)" switch and `window.uplinkSampleControls` ship with the sample adapter; take both
  out when the real API and sign-in replace it.
- Kurdish and Arabic words of the dashboard tours, submissions, leads, home sections, areas, team,
  settings and activity screens are drafts for the owner to check. Area nesting
  (`AREA_PARENT_KIND`), the submission flow (`nextSubmissionStatuses`) and `keepsAnOwner` live in contracts
  for the sample API and the dashboard; the API domain writes nesting and the owner rule out itself, and
  `areas/domain/vocabulary.test.ts` and `auth/domain/staff-changes.test.ts` keep them in step. The
  submissions module (Iteration 6) does the same for the flow.
- No plain `#place` links in the dashboard: they add a history entry the router ignores on Back. The skip
  link (`shell/skip-link.tsx`) moves the focus itself and stays a plain link without JavaScript (#109).

- App config (mobile): `src/lib/app-config-copy.ts` keeps the last good answer on the phone (MMKV `app-config`),
  checked with `appConfigSchema` when read and dropped when it does not match (#68). The app starts with it and
  refreshes behind, so `useAppConfig` can have `isError` and `data` together: show an error only when `data` is
  undefined. When the real API replaces the samples in the app: wrap it with `keepAppConfig` in `app/_layout.tsx`,
  and rename the key, or a test phone starts once with the sample phone numbers. Also decide then how an old app
  reads a config with a field it does not know: the strict schema refuses the whole answer, so that app would
  keep its copy and never see a new minimum version.
- Errors that must not stop the mobile app go to `reportError` (`src/lib/report-error.ts`), which passes them to
  the app's global error handler. Sentry (Iteration 5) hooks that handler; check that these arrive.
- Motion (mobile): open a house from a card with `useOpenHouse` (`src/features/photo-flight`), which flies the
  card's photo to the hero; `PhotoFlight` in `app/_layout.tsx` draws it. Sums live in plain worklet files with
  tests (`row-motion.ts`, `flight-path.ts`, `hero-motion.ts`). Only transforms and opacity move. The door into
  the tour is `TourDoor` in `src/features/listing`; it relies on the tour being dark and fading in. The zoom
  through a door inside the tour is `createDoorZoom` in `packages/tour-viewer`.
  A screen that another one covers, or that a swipe back starts to close, stays mounted: anything drawn over
  the app or about to open a screen stops with `useOnLeave` (`src/lib/use-on-leave.ts`). The router opens a
  screen a moment after `push`, so guard double taps with a flag as well as `isFocused()`.

- Look at every screen (mobile): `e2e/walk-ckb.yaml`, `walk-ar.yaml` and `walk-en.yaml` open every screen in one
  language and take a picture of each (about 8 minutes a run). Set light or dark on the phone first, and add new
  screens to the parts in `e2e/walk/`. Pictures land in `~/.maestro/tests/<run>/<flow>/takeScreenshot`.
- Text on the phone (mobile): Android ignores `writingDirection`, so `AppText` puts an invisible mark in front of
  Kurdish and Arabic lines that start with Latin letters, and lets words wrap after a hyphen
  (`src/ui/android-text.ts`). Android icons are letters too, so `Icon` divides their size by the text size. Coloured text over a photo gets
  a solid pill, not glass, and text on a sheet is `text2`: `text3` on iOS glass falls under 4.5:1.
- Keyboard (mobile): `automaticallyAdjustKeyboardInsets` does nothing on Android. Wrap a scroll view that holds
  text fields in `KeyboardRoom` (`src/ui/keyboard-room.tsx`), or the keyboard covers the field on a small phone.
- Status bar (mobile): `StatusBarCover` hides what scrolls under the clock on the tab screens. A `Modal` on iOS
  keeps the status bar it opened with, unless `StatusBar` changes after `onShow` (`photo-viewer.tsx`).

- Search (mobile): filters live in `useFilterStore` (`src/features/search`), in memory only. An unset filter
  is an `undefined` key; filters that cannot go together are dropped with contracts' `filterProblems`
  (`withoutConflicts`). Screens read and set them with `useCityFilters(cityId)`, which drops the picked
  areas and map box in another city. The map box (`bbox`, "Search this
  area") also goes when Results closes. The city itself is onboarding's `useCurrentCity()`.
  A house card that opens its page and keeps its heart is `ResultCard`.

## Open questions

- Domain for API, dashboard, media (owner): none bought yet, the website is still on its free
  `pages.dev` address. Needed by Iteration 2 (staging).
