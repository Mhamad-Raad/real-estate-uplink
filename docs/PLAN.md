# Plan: architecture, stack and decisions

Owner-facing version: https://claude.ai/artifact/VTdtyNdTyVLB2voqrwr4nN
If this file and the online plan disagree, this file wins for technical details; ask the owner if a
product decision differs.

## 1. Product in one paragraph

A mobile app (iOS + Android) to buy, buy on installments, or rent houses, apartments and farms in
Slemani and Erbil, whose main selling point is a walk-through 360° tour of each one. The app shows one
city at a time: the one the customer is in (§9). Uplink is the agent: owners can submit
their house from the app, staff approve it in the dashboard, and only Uplink's phone/WhatsApp numbers
appear. Each house shows the **official price** and the lower **price through us**, to reward contacting
us through the app. A web dashboard runs everything. Languages: Kurdish Sorani (default), Arabic,
English.

## 2. Repo layout

```
real-estate-uplink/
  apps/
    mobile/          Expo app
    dashboard/       Next.js admin dashboard
    api/             Hono API + worker (two entry points, one codebase)
    web/             Iteration 9: share pages + web tours; later the portfolio
  packages/
    contracts/       Zod schemas: every request, response, enum, filter. Source of all types.
    db/              Drizzle schema, migrations, seed (imported only by apps/api)
    api-client/      typed fetch client + TanStack Query hooks + query keys
    tour-viewer/     Photo Sphere Viewer wrapper, built two ways:
                       - ESM library for dashboard and web
                       - single-file HTML bundle shipped inside the mobile app for the WebView
    pano2vr/         reads a Pano2VR folder's pano.xml, and joins and cuts room images (api)
    design-tokens/   tokens as TS objects + generated CSS variables + Tailwind preset
    i18n/            messages (ckb, ar, en), formatters (number, money, area, date, phone),
                     text normalization for search
    config/          eslint, tsconfig bases, prettier
  infra/
    docker/          compose files: local, staging, production
    caddy/           Caddyfile
    backup/          pgBackRest config, restore runbook
  scripts/           repo scripts (commit message check, etc.)
  docs/              PLAN, ITERATIONS, DESIGN, DECISIONS, REVIEW-LOG
  .claude/           agent settings + senior-reviewer agent
  .github/           workflows, PR template, CODEOWNERS
```

Tooling: pnpm workspaces, Turborepo (cached `lint`, `typecheck`, `test`, `build`), Node 24 LTS,
TypeScript strict. Expo in a pnpm monorepo is verified in Spike D (Iteration 0); if isolated installs
break native builds, set `node-linker=hoisted` for the repo and record it in `DECISIONS.md`.

## 3. Mobile app (`apps/mobile`)

| Concern | Choice |
| --- | --- |
| Framework | Expo, latest stable SDK at Iteration 0 (check with `npx expo --version` and the changelog), New Architecture, Hermes |
| Navigation | Expo Router, typed routes, native tabs (system Liquid Glass tab bar on iOS 26+) |
| Glass | `expo-glass-effect` (`GlassView`, `GlassContainer`) on iOS 26+; `expo-blur` fallback; one `<Glass>` component in `src/ui` chooses; checks `isLiquidGlassAvailable()` and Reduce Transparency |
| Native UI | `@expo/ui` where a native control is better (pickers, sliders, menus, sheets) |
| Motion | Reanimated + Gesture Handler; shared-element style transition card → detail; `expo-haptics` |
| Images | `expo-image` with blurhash/thumbhash placeholders, sized URLs per device pixel ratio |
| Lists | FlashList |
| Data | `packages/api-client` (TanStack Query) + persisted cache in MMKV; retries with backoff |
| UI state | Zustand for filters and small UI state only |
| Maps | `@maplibre/maplibre-react-native` with free OpenFreeMap vector tiles (no key, no account) and our own style built from the design tokens, light and dark; clustering and price pins drawn by the map from one GeoJSON source (Spike C checks street and label quality in Slemani/Erbil) |
| 360° tour | `react-native-webview` loading the bundled `tour-viewer` page, built into the app as a JS string module; typed message bridge (`load`, `goToScene`, `sceneChanged`, `hotspotTapped`, `error`, `memoryWarning`) |
| i18n | `packages/i18n` + i18next; `expo-localization`; RTL via `I18nManager.forceRTL` + `reloadAppAsync()` from `expo` after a language change that flips the direction |
| Fonts | Space Grotesk, JetBrains Mono, Vazirmatn via `expo-font` (embedded at build time) |
| Storage | MMKV (cache, saved houses, install id); SecureStore not needed in v1 (no user accounts) |
| Builds | EAS Build (profiles: development, preview, production); local builds as fallback |
| Updates | EAS Update channels per profile; runtime version policy `fingerprint` |
| Errors | Sentry (`@sentry/react-native`) |
| Tests | Jest + React Native Testing Library for logic components; Maestro flows for journeys |

**Folder layout**

```
apps/mobile/
  app/                     Expo Router routes only (thin: import a screen from src/features)
  src/
    features/
      home/  search/  map/  listing/  tour/  contact/  saved/  submit/  settings/  onboarding/
        flat files (components, hooks, view models) plus index.ts;
        screens/ for the route screens once a feature has more than one
    ui/                    the kit (Glass, Button, Chip, Card, PriceTag, Badge360, Sheet, …)
    lib/                   install id, analytics events queue, version check, deep links
    mocks/                 Iteration 1 mock repository (built from packages/contracts factories)
```

**Install ID:** a random UUID stored in MMKV, sent as `X-Install-Id`. It is not a security boundary;
it de-duplicates events and rate-limits public writes together with the IP.

**Version gate:** on launch the app calls `GET /v1/app-config`. If its build is below
`minSupportedVersion` it shows the "please update" screen with store links.

## 4. Dashboard (`apps/dashboard`)

| Concern | Choice |
| --- | --- |
| Framework | Next.js 16 App Router, React 19, TypeScript strict |
| Styling | Tailwind (preset from `design-tokens`), shadcn/ui restyled; logical CSS only |
| Data | `packages/api-client` (TanStack Query) in client components; server components may read too, with the browser's cookies (see API access) |
| Forms | React Hook Form + Zod resolvers from `contracts` |
| Tables | TanStack Table (server-side paging, sorting, filters) |
| Ordering | dnd-kit (featured order, tour rooms, photo order) |
| Uploads | `@uppy/core` (queue, progress, retry) with our own small uploader → signed part URLs from the API → R2; resumable |
| Maps | MapLibre GL JS with the same OpenFreeMap tiles and the same style as the app, for pin placement and area shapes |
| Tour editor | `packages/tour-viewer` in editor mode |
| Charts | small, for the overview only (follow `dataviz` guidance) |
| API access | same origin: the dashboard serves the staff API under its own host (`admin.<domain>/v1/staff/*` and `/v1/docs`). A route handler passes each call on to the API on the private network (`API_PRIVATE_ORIGIN`, read at run time; unset means sample data and no API routes), unchanged: same path, the API's own cookies, Origin and idempotency key, and `X-Forwarded-For` as Caddy wrote it. The session cookie is a `__Host-` cookie of the dashboard host. Server components call the API the same way with the browser's cookies (GET only), so the shell checks the session on the server and pages can render data there. The browser never calls `api.<domain>` for staff data |
| Tests | Vitest + Testing Library; Playwright for flows |
| Mocks | the in-memory sample adapter from `packages/api-client` (`createSampleApi`, `createSampleStaffAuth`), built from the `contracts` samples, the same one the mobile app uses. With the API configured, what it serves (sign-in, houses, areas, settings) comes from it and the rest stays on samples until its routes exist; both adapters pass the same contract suites (`@uplink/api-client/testing`) |

Screens: Login (+ TOTP), Overview, Houses (table + editor: Details, Prices, Location, Photos,
360° tour, Translations, History), Tour editor, Submissions, Leads, Home sections, Areas, Team, Settings,
Activity log. Roles: Owner, Admin, Agent, Photographer, Viewer (matrix in §7).

## 5. API (`apps/api`)

| Concern | Choice |
| --- | --- |
| HTTP | Hono on Node 24, `@hono/zod-openapi` (OpenAPI 3.1 from the schemas), served at `/v1` |
| DB | PostgreSQL 18 (for built-in `uuidv7()` ids) with PostGIS and `pg_trgm`; Drizzle ORM + drizzle-kit migrations; the API logs in as a member of the database's app role (`<database>_app`, owns nothing), migrations as the owner |
| Auth | Better Auth (email + password, sessions, admin/roles, TOTP 2FA), Drizzle adapter |
| Jobs | pg-boss (queue in Postgres); worker is a second entry point of the same app |
| Images | sharp (libvips); `limitInputPixels` set; one tiling job at a time |
| Storage | Cloudflare R2 via S3 API (`@aws-sdk/client-s3` + presigner); MinIO locally |
| Email | Resend; Mailpit locally |
| Alerts | Telegram bot (new lead, new submission, failed job) |
| Logs | Pino JSON logs with request id; no personal data in logs |
| Errors | Sentry |
| Config | env parsed with Zod at startup; the app refuses to start on missing or bad config |

**Module layout (each feature)**

```
apps/api/src/
  main.ts                  composition root for HTTP
  worker.ts                composition root for jobs
  config/                  env schema
  shared/
    kernel/                Result, DomainError, ids, clock, money, pagination, permissions types
    http/                  error mapper, request id, rate limit, auth middleware, install id
    infrastructure/        db client, storage client, queue client, logger, mailer, telegram
  modules/
    listings/
      domain/              Listing entity, value objects (Money, ListingCode, Location), policies
      application/         use cases (create, update, changeStatus, setPrices, feature, search…), ports
      infrastructure/      DrizzleListingRepository, search query builder
      interface/http/      routes (public + staff), presenters (public + staff)
    media/ tours/ submissions/ leads/ events/ home-sections/ areas/ settings/ staff/ audit/ auth/
```

**API conventions**

- Base path `/v1`. Public routes under `/v1/public/*`, staff routes under `/v1/staff/*`.
- One error format: `{ "error": { "code": "LISTING_PRICE_INVALID", "message": "…", "details": {…}, "requestId": "…" } }`.
  Messages are English for logs; apps translate by `code`.
- Cursor pagination: `?cursor=…&limit=…` (max 50), response `{ items, nextCursor }`.
- Optimistic concurrency: staff writes send `version`; mismatch → `409 VERSION_CONFLICT`.
- Idempotency key header on public writes (submissions, call-backs, events batch).
- Rate limits (Postgres-backed store): public writes per install id and per IP; login per account and IP.
- CORS: only our web origins, on public routes, without credentials; staff routes send no CORS headers
  (the dashboard serves them same-origin). The mobile app does not need CORS.

## 6. Data model (main tables)

| Table | Fields (main) |
| --- | --- |
| `listings` | id, code (`UPL-0001`, sequence), status, property_type (`house`/`apartment`/`farm`), deal (`sale`/`rent`), payment (`cash`/`installments`), official_price, our_price, currency (`USD`/`IQD`), price_usd_cents (derived for filters), down_payment, monthly_payment, installment_months, rent_period (`monthly`/`yearly`), deposit, bedrooms, bathrooms, size_m2, land_m2, floors, floor_number, year_built, furnished, features (text[] of codes), deed_type, area_id, location (geography Point), public_location (the same point, snapped when hidden; map search uses only this), location_precision (`exact`/`approximate`), address_i18n, title_i18n, description_i18n, search_text (normalized), featured_until, featured_rank, published_at, closed_at (sold or rented), owner_agreement_media_id, created_by, updated_by, version, timestamps, deleted_at |
| `listing_prices` | listing_id, field, old_value, new_value, currency, deal, rent_period (the basis the change was made in), changed_by, changed_at |
| `media` | id, listing_id, kind (`photo`/`panorama`/`document`), storage_key, status (`uploading`/`processing`/`ready`/`failed`), width, height, bytes, variants (jsonb), placeholder (thumbhash), sort_order, is_private, checksum |
| `tours` | id, listing_id (one tour per house), status, start_scene_id, version, published (jsonb), published_version, published_at. The rows below it are the draft staff work on; `published` is the copy customers get |
| `tour_scenes` | id, tour_id, key, media_id (its `variants` hold the tiles), name_i18n, is_name_by_staff, source_room_id (the room in the Pano2VR folder), floor, sort_order, initial_yaw, initial_pitch |
| `tour_links` | id, from_scene_id, to_scene_id, yaw, pitch, label_i18n, target_yaw |
| `tour_hotspots` | id, scene_id, yaw, pitch, title_i18n, body_i18n, icon |
| `tour_imports` | id, listing_id (one per house), status, folder_hash, start_scene_key, timestamps: the Pano2VR folder being sent, or how the last one ended |
| `tour_import_rooms` | id, import_id, key, sort_order, source_room_id, name_i18n, media_id, tile layout, start view, links (jsonb): the rooms of a running import |
| `submissions` | id, reference (`SUB-0001`), owner_name, owner_phone (E.164), area_id, property_type, deal, asking_price, currency, bedrooms, size_m2, notes, consent_at, install_id, status (`new`/`contacted`/`visit_planned`/`converted`/`rejected`), reject_reason, listing_id, assigned_to, timestamps |
| `leads` | id, listing_id, channel (`call`/`whatsapp`/`callback`), name, phone, preferred_time, install_id, locale, status (`new`/`contacted`/`visit_booked`/`negotiating`/`won`/`lost`), assigned_to, notes, timestamps |
| `events` | id, type (`view`/`tour_open`/`save`/`share`/`call_tap`/`whatsapp_tap`), listing_id, install_id, created_at; unique per (type, listing, install, hour); partition by month when large |
| `listing_scores` | listing_id, hot_score, computed_at (job every 15 min, last 14 days, time-decayed) |
| `home_sections` | id, type (`manual`/`hot`/`latest`/`saved_filter`), title_i18n, filter (jsonb), item_ids (manual), sort_order, is_active, max_items |
| `areas` | id, parent_id, kind (`governorate`/`city`/`neighborhood`), name_i18n, aliases (text[]), search_text, boundary (geography Polygon, optional), centroid, map_view (cities only: zoom and bounds, holding the centroid), archived_at (archived areas stay on their houses, hidden from customers and pickers), version, timestamps |
| `staff`, sessions, accounts | from Better Auth + role column |
| `audit_log` | actor_id, action, entity, entity_id, before (jsonb), after (jsonb), ip, at |
| `settings` | key, value (jsonb), version, updated_at, updated_by: one row per group (`contact`, `minSupportedVersion` per platform, `exchangeRate` with `usdToIqd`, `featureFlags`, `cities` = the ids of the cities on offer, in order). A row's updated_at and updated_by are its group's last change, so the rate's "last updated" is its row's |

Indexes: GIST on `listings.location`; partial indexes on the houses customers can see (published, reserved,
sold or rented, not deleted): GIST on `public_location::geometry` for the map box, composite for common filters
(deal, payment, property_type, area_id, price_usd_cents), newest (`published_at` desc, code) and
`price_usd_cents`; trigram GIN on `search_text`;
staff list orders (updated, status and updated, USD price) on houses not deleted;
`events (listing_id, created_at)`.

Listings rows are whole: prices, size, place, description, owner and `updated_by` are NOT NULL, and
checks back up the domain (deal, payment and terms agree; Featured has both until and rank; the public
point equals the exact point unless the place is approximate). A trigger on `media` bumps
`listings.version` and `updated_at` when a change to a house's files is one its reads or publishing
can see (a ready file added, deleted, moved, reordered, made private or changed; a file becoming ready or leaving
ready), so a save over an older read is a conflict. Upload progress and checksums do not bump it. A house's owner agreement file cannot be deleted while the house names it (RESTRICT).

**Listing status machine** (enforced in the domain):
`draft → in_review → published → (reserved ↔ published) → sold | rented → archived`;
`in_review → rejected → draft`; any → `archived` by Admin. `published` requires: title in ckb, both
prices valid, at least 5 ready photos, an owner agreement document, and an area that is not archived
(also when a reserved house goes back on the market). Location and area are always set (NOT NULL).
Sales end `sold`, rentals end `rented`; once sold or rented (`closed_at` set) a house keeps its deal
(sale or rent). Sold/rented stay visible with a badge for 30 days, then `archived` by a job. Archived
is final: its price no longer changes. Leaving the market (sold, rented or archived) frees the
house's Featured place; only a published or reserved house can be given one, for at most a year
ahead.

**Price rules** (domain): `our_price ≤ official_price`; both > 0; installments need down payment,
monthly amount and months (1–360), a down payment below our price, and
`down + monthly × months ≥ our_price`; rent needs a period. Every change writes `listing_prices`,
months included; a change of currency, rent period or deal ends the old values and starts new ones.

**Currency:** listings keep their currency. `price_usd_cents` is set when the price changes, and
every minute the worker corrects the houses whose value does not fit the `usdToIqd` setting, so a missed
update mends itself. The dashboard warns if `usdToIqd` is older than 7 days. Apps show the
listing's own currency.

## 7. Roles and permissions

| Action | Owner | Admin | Agent | Photographer | Viewer |
| --- | --- | --- | --- | --- | --- |
| View everything in dashboard | ✓ | ✓ | ✓ | ✓ (own tasks) | ✓ |
| Create/edit houses | ✓ | ✓ | ✓ | – | – |
| See a house's owner (name, phone) and internal notes | ✓ | ✓ | ✓ | – | – |
| Set prices | ✓ | ✓ | ✓ | – | – |
| Publish / archive | ✓ | ✓ | – | – | – |
| Upload media, build tours | ✓ | ✓ | ✓ | ✓ | – |
| Submissions and leads | ✓ | ✓ | ✓ | – | – |
| Home sections, featured | ✓ | ✓ | – | – | – |
| Read areas, settings | ✓ | ✓ | ✓ | ✓ | ✓ |
| Areas, settings | ✓ | ✓ | – | – | – |
| Team and roles | ✓ | – | – | – | – |

Moving a house to `published` (also back from `reserved`) or `rejected` is "Publish", to `archived`
is "Archive"; publishing and hiding a tour is "Publish" too; the other steps (`draft`, `in_review`, `reserved`, `sold`, `rented`) are "edit houses".
A house save that changes the price also needs "Set prices", and one that changes the Featured place
needs "featured".

Owner and Admin must use TOTP. Permissions are checked in use cases via a `can(actor, action, resource)`
policy, and covered by tests.

## 8. 360° pipeline

1. Dashboard asks `POST /v1/staff/media/uploads` → API creates a `media` row (`uploading`) and returns
   multipart signed URLs (15 min, content-type `image/jpeg|png|webp`, max 80 MB, key
   `raw/<listingId>/<mediaId>`).
2. The dashboard's uploader sends the parts directly to R2; on completion it calls `…/complete`.
3. API enqueues `media.process`. Worker: verifies type by magic bytes, checks 2:1 ratio for panoramas,
   strips metadata by re-encoding, writes:
   - photos: AVIF + WebP + JPEG at 480/960/1600/2400 px wide, thumbhash
   - panoramas: `base` 2048×1024 JPEG (preview), `low` 4096 width, and equirectangular tiles
     (512 px tiles; e.g. 8192 width → 16×8; 16384 → 32×16 as a second level) for the
     Photo Sphere Viewer equirectangular tiles adapter
   - all under content-hashed keys (`public/…`), cache `immutable, max-age=31536000`
4. **Tours come from a Pano2VR output folder** (agreed 2026-12-31). Staff pick the folder on the house's tour
   page. The API alone reads its `pano.xml` (at most 2 MB, no DOCTYPE), the browser packs each room's tiles
   into one file and sends it like any upload, and the worker makes the room's `base`, `low` and tiles from
   it. When every room is ready they become the draft: rooms, doors, names and start views.
   - The same folder goes on where it stopped; another one is refused until the import is cancelled. An
     import ends after a day with nothing happening (up to 7 days while a room waits for the worker).
   - A newer folder replaces the rooms and keeps the names staff wrote.
   - Files no longer used are deleted at once, or after 24 hours if the tour was ever published.
5. Tour editor (dashboard) places links/hotspots by clicking on the sphere (yaw/pitch from the viewer),
   sets each scene's start view, orders rooms, previews.
6. Publish → validation (every scene reachable from start, no link to itself, every scene ready; a draft may
   break these) → `published` is written and `tours.version++`. `GET /v1/public/listings/{code}/tour` serves
   that copy with an ETag. Names may be English only.
7. Viewer (`packages/tour-viewer`): loads base instantly, then tiles in view; smooth transition between
   scenes; gyroscope toggle; door markers pulse; room list; info points; low-memory mode caps the tile
   level on devices with little RAM or after a `memoryWarning`; no WebGL → photo gallery fallback.
   Accessible alternative: the room list + gallery with scene names.

Owner submissions from the app use the same flow with `is_private = true`, a separate `private/` prefix
in a bucket with no public access, at most 10 photos of 10 MB, and staff view them through short-lived
signed GET URLs.

## 9. Search

`GET /v1/public/listings` with filters: city_id, deal, payment, property_type[], area_ids[], bbox
(map), price_min/max (USD), down_payment_max, monthly_max, rent_period, bedrooms_min, bathrooms_min,
size_min/max, furnished, features[], has_tour, q (text), sort (`newest`, `price_asc`, `price_desc`,
`hot`). Text search matches the house's normalized `search_text` (titles and code only, never the
address) and the areas' own `search_text` (names and aliases): every typed word must be
part of a word there. Kurdish and Arabic letter variants match; misspelled words do not (no typo help at
launch, agreed 2027-01-01). A matching
area finds the houses in it and in every area below it in the tree. Map uses bbox + `ST_Intersects` on the public point (snapped when the location is hidden, so a shrinking box cannot find the exact place), returns compact pins `{id, lat, lng, price, currency}`;
clustering on device. Exact location is never returned when `location_precision = approximate`
(the API returns a point snapped to a ~300 m grid and `precision: "approximate"`).

**City.** Home, search, map, similar houses and the home sections show one city at a time.

- On first launch, after the language and a three-screen intro (360° tours, price through us, contact only
  us; see `DESIGN.md`), the app explains why and asks for approximate location. It picks
  the nearest city we serve, within 60 km. If the customer says no, or is somewhere else, they pick
  Slemani or Erbil themselves.
- The city is always visible on Home and can be changed there and in Settings. A manual choice wins over
  the location until the customer changes it.
- The location stays on the phone. Only the chosen `city_id` is sent to the API.
- Saved houses and links to a house work for every city.
- The list of cities (id, name, centre) comes from `GET /v1/public/app-config`, so a new city needs no
  app update. A listing's city is the `city` above its area.

**Property types.** House, apartment and farm for now. New types are added to the one list in
`packages/contracts`. Fields follow the type: floor number only for apartments; land size for houses and
farms; bedrooms and bathrooms are optional for farms.

## 10. Security and privacy checklist

- Location: approximate only, asked once with a reason, never sent to us and never stored on the server.
- Argon2id passwords (Better Auth), TOTP for Owner/Admin, session expiry 7 days idle / 30 days max,
  lockout and slow-down after failed logins.
  - Better Auth runs as a library behind our own `/v1/staff/auth` routes; its own routes are never
    mounted. Each attempt counts before the password or code is checked (one statement per limit),
    so parallel guesses never pass a limit; a check refused by one limit gives the others their
    try back, and a check that could not run (server busy, database down) costs none. All limits
    are per 15 minutes, and every one also counts 20 wrong secrets per address (an IPv6 client
    counts per /64; an IPv4-mapped address as its IPv4), except from a known device of the member.
    Same answer for an unknown email and for a turned-off member. A rough cap of 300 sign-in writes a
    minute per address stops floods; a browser with a rightly signed device cookie skips it (checked
    by signature only), and its per-device limits still apply. At most 2 password hashes run at
    once and 50 wait; past that the API answers `SERVER_BUSY` (503, Retry-After).
  - Sign-in passwords: a full sign-in sets a known-device cookie (signed with its own key from
    `AUTH_SECRET`, httpOnly, SameSite Strict, Secure in production, path `/v1/staff/auth`, 90 days)
    holding the member, a random device id and the member's device epoch. From a known device, 5
    wrong passwords per email and device; from anywhere else, 5 wrong passwords per email. A
    stranger therefore fills only the email's limit, which pauses for a fixed 15 minutes; the
    member's own browsers keep working. A password reset, a password change, a new phone or turning
    the member off raises the epoch, which forgets every device; the browser that made the change
    (or used the reset link) is remembered again with the new epoch.
  - The password typed again while signed in (password change, two-factor, new backup codes, new
    phone): 5 wrong per member. Codes: 5 wrong end a two-factor sign-in (and its stored row); 10
    wrong per member at sign-in; 10 wrong per member while signed in (setup, new phone, new backup
    codes).
  - Slow-down: except the per-email pause, each pause in a day lasts twice the one before (15 min,
    30 min, 1 h … at most a day). For sign-in codes the third pause in a day holds until a password
    reset (only someone with the password gets that far). A pause emails the member and the owners,
    at most once a day. A password reset lifts the member's pauses.
  - Sign-in writes with no client address are refused (`CLIENT_ADDRESS_UNKNOWN`, 503), never pooled;
    production logs one warning. Caddy is the one proxy the API trusts (`TRUST_PROXY=1`): it
    overwrites `X-Forwarded-For` with the client address (it trusts no incoming one). With Cloudflare
    in front, Caddy lists Cloudflare's ranges in `trusted_proxies` and reads the client from
    `CF-Connecting-IP`. Staff calls come through the dashboard (Caddy → Next → API): Next only fills
    `X-Forwarded-For` in when it is missing, and the dashboard passes it on exactly as Caddy wrote
    it, so the API reads the same chain on both ways in and one `TRUST_PROXY` fits both. The Next
    and API ports are reachable only on the private network, never from outside, or a caller could
    write the header itself.
  - Backup codes and link tokens are stored hashed; the TOTP secret is encrypted, with keys derived
    from `AUTH_SECRET`. An authenticator code works once (90 s). Reset and invite links last 1 hour
    and 3 days and work once; a reset, a password change or turning a member off ends every other
    link and waiting sign-in, a reset ends every session, and a password change or a new phone ends
    every other session.
  - Recovery: new backup codes need the password, then a code; a new phone needs the password and a
    current code (from the app or a backup code) and gets a new secret that replaces the old one
    only once its first code is confirmed. A password change, new backup codes, a new phone and
    turning two-factor off email the member and the owners, and so does resetting a password the
    member had (not an invite's first password).
  - Reset emails: the same answer always, whether sent or not. Per email 3 an hour, then nothing is
    sent (silently, with an audit entry); no new link while one sent in the last 15 minutes still
    works; at most 5 a day per member. Only the per-address limit (10 an hour) answers 429. A request
    from a known device of the member skips those three and the per-address limit, and counts per
    device instead (3 an hour, growing) and against a daily cap of its own (5 per member across their
    devices, which strangers cannot fill), so a stranger cannot keep the member from a link. Its counts
    stay only once the email is sent. A failed send gives the 15-minute
    mark and the day's count back. An owner can also send a member a set-password link from the team
    page, outside the cap (10 an hour per owner, never to themselves, audited also when the send
    fails). Failed sends are logged with the SMTP
    codes only, never the server's reply (it repeats the address).
  - Cookie writes to `/v1/staff/*` must come from the dashboard origin (Origin and Sec-Fetch-Site
    checks). The staff API is served same-origin under the dashboard host (§4), so the browser
    needs no credentialed CORS and staff routes send none. Session, sign-in step and trusted-device
    cookies are `__Host-uplink.*` in production: httpOnly, Secure, path `/`, no Domain, so a sibling
    subdomain can neither set nor shadow them. SameSite stays Lax so a link from an email or a chat
    opens signed in. The known-device cookie is `__Secure-uplink.known_device`, SameSite Strict, path
    `/v1/staff/auth`, which matches through the dashboard because paths are passed on unchanged.
    `DASHBOARD_ORIGIN` is where browsers reach both the dashboard and staff sign-in: the Origin
    check, the auth library's base address and the links in emails all use it.
- RBAC in use cases; audit log on every staff write.
- Separate public/staff presenters + automated tests for private fields.
- Zod validation on every input; body size limits; strict content types.
- Signed upload URLs only; magic-byte check; re-encode every image; private bucket for submissions.
- Rate limits (Postgres-backed) on public writes and login.
- Security headers on dashboard and web (CSP, HSTS, frame-ancestors none, referrer policy).
- Secrets only in environment; gitleaks in CI; Renovate + `pnpm audit` gate.
- Backups encrypted (pgBackRest repo cipher), restore drill monthly.
- Personal data retention: leads and submission contact details deleted after 24 months unless linked
  to an active deal; deletion on request.
- Privacy policy + terms in three languages before beta; store privacy forms filled from what we
  actually collect (install id, events, form data). No cross-app tracking, so no tracking prompt.
- Map tiles and fonts load from OpenFreeMap (`tiles.openfreemap.org`), which sees the device's IP address
  and the area viewed. The privacy policy and store privacy forms must list it. The Android app declares
  approximate location (`ACCESS_COARSE_LOCATION`, from the map library; exact location is removed), and
  the store form must say so. The dashboard CSP must allow `tiles.openfreemap.org` (`connect-src`);
  the worker of MapLibre GL JS comes from our own host.

## 11. Hosting, environments, delivery

| Part | Where |
| --- | --- |
| API, worker, Postgres, dashboard, (later) web | One VPS, 8 GB RAM (Hetzner), Docker Compose, Caddy for HTTPS |
| Media | Cloudflare R2 (`public` bucket behind a custom media domain + CDN; `private` bucket, no public access) |
| Backups | pgBackRest → R2: nightly full + continuous WAL, 30-day retention |
| DNS/CDN | Cloudflare |
| Email | Resend |
| Errors | Sentry |
| Mobile builds | EAS (free tier), local builds as fallback |

Environments: `local` (Docker: Postgres+PostGIS, MinIO, Mailpit), `staging` (same VPS, own database and
bucket, own subdomains), `production`. Deploys: GitHub Actions builds images to GHCR, then deploys over
SSH on merge to `main` (staging) and on tag `v*` (production). Migrations run as a one-off container
before the new version starts; they are backward compatible (expand → migrate → contract).

Domains (to confirm): `api.<domain>`, `admin.<domain>`, `media.<domain>`, later `<domain>` for web.
`api.<domain>` serves the public routes (mobile app, web); staff use only `admin.<domain>`, whose
dashboard reaches the API over the Compose network (`API_PRIVATE_ORIGIN`, e.g. `http://api:4000`).

## 12. CI (GitHub Actions)

On every pull request: install (cached), `lint`, `typecheck`, `test` (Turbo affected), API integration
tests with Postgres service, dashboard Playwright on preview build, commit/PR message check
(`scripts/check-commit-message.mjs --range` and `--text`), gitleaks, dependency audit, layer-boundary
check, bundle size check for dashboard. Before each mobile release: Maestro flows on a preview build.

## 13. Quality targets

| Target | Limit |
| --- | --- |
| Mobile cold start (mid-range Android) | < 2.5 s |
| Animations and scrolling | 60 fps on mid-range Android |
| Tour first view on 4G | < 1.5 s (base image) |
| Tour memory (mid-range Android) | no crash after visiting 15 rooms |
| API p95 | < 200 ms with 5,000 listings |
| Dashboard LCP (lab, mobile) | < 2.5 s |
| List photos | < 120 KB each |
| Accessibility | VoiceOver/TalkBack usable, contrast 4.5:1, Dynamic Type up to XXL without clipping |

## 14. Test devices

- iPhone on iOS 26+ (glass) and one iPhone on an older iOS if available (fallback).
- A mid-range Android (for example Samsung Galaxy A-series), the main performance target.
- Dashboard: Chrome and Safari desktop; one phone width for quick checks.
