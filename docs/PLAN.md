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

| Concern    | Choice                                                                                                                                                                                                                                                                                  |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Framework  | Expo, latest stable SDK at Iteration 0 (check with `npx expo --version` and the changelog), New Architecture, Hermes                                                                                                                                                                    |
| Navigation | Expo Router, typed routes, native tabs (system Liquid Glass tab bar on iOS 26+)                                                                                                                                                                                                         |
| Glass      | `expo-glass-effect` (`GlassView`, `GlassContainer`) on iOS 26+; `expo-blur` fallback; one `<Glass>` component in `src/ui` chooses; checks `isLiquidGlassAvailable()` and Reduce Transparency                                                                                            |
| Native UI  | `@expo/ui` where a native control is better (pickers, sliders, menus, sheets)                                                                                                                                                                                                           |
| Motion     | Reanimated + Gesture Handler; shared-element style transition card → detail; `expo-haptics`                                                                                                                                                                                             |
| Images     | `expo-image` with blurhash/thumbhash placeholders, sized URLs per device pixel ratio                                                                                                                                                                                                    |
| Lists      | FlashList                                                                                                                                                                                                                                                                               |
| Data       | `packages/api-client` (TanStack Query) + persisted cache in MMKV; retries with backoff                                                                                                                                                                                                  |
| UI state   | Zustand for filters and small UI state only                                                                                                                                                                                                                                             |
| Maps       | `@maplibre/maplibre-react-native` with free OpenFreeMap vector tiles (no key, no account) and our own style built from the design tokens, light and dark; clustering and price pins drawn by the map from one GeoJSON source (Spike C checks street and label quality in Slemani/Erbil) |
| 360° tour  | `react-native-webview` loading the bundled `tour-viewer` page, built into the app as a JS string module; typed message bridge (`load`, `goToScene`, `sceneChanged`, `hotspotTapped`, `error`, `memoryWarning`)                                                                          |
| i18n       | `packages/i18n` + i18next; `expo-localization`; RTL via `I18nManager.forceRTL` + `reloadAppAsync()` from `expo` after a language change that flips the direction                                                                                                                        |
| Fonts      | Space Grotesk, JetBrains Mono, Vazirmatn via `expo-font` (embedded at build time)                                                                                                                                                                                                       |
| Storage    | MMKV (cache, saved houses, install id); SecureStore not needed in v1 (no user accounts)                                                                                                                                                                                                 |
| Builds     | EAS Build (profiles: development, preview, production); local builds as fallback                                                                                                                                                                                                        |
| Updates    | EAS Update channels per profile; runtime version policy `fingerprint`                                                                                                                                                                                                                   |
| Errors     | Sentry (`@sentry/react-native`)                                                                                                                                                                                                                                                         |
| Tests      | Jest + React Native Testing Library for logic components; Maestro flows for journeys                                                                                                                                                                                                    |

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

| Concern             | Choice                                                                                                                                            |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Framework           | Next.js 16 App Router, React 19, TypeScript strict                                                                                                |
| Styling             | Tailwind (preset from `design-tokens`), shadcn/ui restyled; logical CSS only                                                                      |
| Data                | `packages/api-client` (TanStack Query) in client components; server components call the API with the session cookie                               |
| Forms               | React Hook Form + Zod resolvers from `contracts`                                                                                                  |
| Tables              | TanStack Table (server-side paging, sorting, filters)                                                                                             |
| Ordering            | dnd-kit (featured order, tour rooms, photo order)                                                                                                 |
| Uploads             | Uppy with AWS S3 multipart plugin → signed part URLs from the API → R2; resumable                                                                 |
| Maps                | MapLibre GL JS with the same OpenFreeMap tiles and the same style as the app, for pin placement and area shapes                                   |
| Tour editor         | `packages/tour-viewer` in editor mode                                                                                                             |
| Charts              | small, for the overview only (follow `dataviz` guidance)                                                                                          |
| API access          | same origin: Next rewrites `/api/*` to the API, so the session cookie is first-party, `SameSite=Lax`, `HttpOnly`, `Secure`                        |
| Tests               | Vitest + Testing Library; Playwright for flows                                                                                                    |
| Mocks (Iteration 1) | the in-memory sample adapter from `packages/api-client` (`createSampleApi`), built from the `contracts` samples, the same one the mobile app uses |

Screens: Login (+ TOTP), Overview, Houses (table + editor: Details, Prices, Location, Photos,
360° tour, Translations, History), Tour editor, Submissions, Leads, Home sections, Areas, Team, Settings,
Activity log. Roles: Owner, Admin, Agent, Photographer, Viewer (matrix in §7).

## 5. API (`apps/api`)

| Concern | Choice                                                                               |
| ------- | ------------------------------------------------------------------------------------ |
| HTTP    | Hono on Node 24, `@hono/zod-openapi` (OpenAPI 3.1 from the schemas), served at `/v1` |
| DB      | PostgreSQL 17+ with PostGIS and `pg_trgm`; Drizzle ORM + drizzle-kit migrations      |
| Auth    | Better Auth (email + password, sessions, admin/roles, TOTP 2FA), Drizzle adapter     |
| Jobs    | pg-boss (queue in Postgres); worker is a second entry point of the same app          |
| Images  | sharp (libvips); `limitInputPixels` set; one tiling job at a time                    |
| Storage | Cloudflare R2 via S3 API (`@aws-sdk/client-s3` + presigner); MinIO locally           |
| Email   | Resend; Mailpit locally                                                              |
| Alerts  | Telegram bot (new lead, new submission, failed job)                                  |
| Logs    | Pino JSON logs with request id; no personal data in logs                             |
| Errors  | Sentry                                                                               |
| Config  | env parsed with Zod at startup; the app refuses to start on missing or bad config    |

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
- CORS: only the dashboard and web origins; the mobile app does not need CORS.

## 6. Data model (main tables)

| Table                       | Fields (main)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `listings`                  | id, code (`UPL-0001`, sequence), status, property_type (`house`/`apartment`/`farm`), deal (`sale`/`rent`), payment (`cash`/`installments`), official_price, our_price, currency (`USD`/`IQD`), price_usd_cents (derived for filters), down_payment, monthly_payment, installment_months, rent_period (`monthly`/`yearly`), deposit, bedrooms, bathrooms, size_m2, land_m2, floors, floor_number, year_built, furnished, features (text[] of codes), deed_type, area_id, location (geography Point), location_precision (`exact`/`approximate`), address_i18n, title_i18n, description_i18n, search_text (normalized), featured_until, featured_rank, published_at, sold_at, owner_agreement_media_id, created_by, updated_by, version, timestamps, deleted_at |
| `listing_prices`            | listing_id, field, old_value, new_value, currency, changed_by, changed_at                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `media`                     | id, listing_id, kind (`photo`/`panorama`/`document`), storage_key, status (`uploading`/`processing`/`ready`/`failed`), width, height, bytes, variants (jsonb), placeholder (thumbhash), sort_order, is_private, checksum                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `tours`                     | id, listing_id, status, start_scene_id, version, published_at                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `tour_scenes`               | id, tour_id, media_id, name_i18n, floor, sort_order, initial_yaw, initial_pitch, tiles (jsonb: width, cols, rows, levels, base url)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `tour_links`                | id, from_scene_id, to_scene_id, yaw, pitch, label_i18n, target_yaw                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `tour_hotspots`             | id, scene_id, yaw, pitch, title_i18n, body_i18n, icon                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `submissions`               | id, reference (`SUB-0001`), owner_name, owner_phone (E.164), area_id, property_type, deal, asking_price, currency, bedrooms, size_m2, notes, consent_at, install_id, status (`new`/`contacted`/`visit_planned`/`converted`/`rejected`), reject_reason, listing_id, assigned_to, timestamps                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `leads`                     | id, listing_id, channel (`call`/`whatsapp`/`callback`), name, phone, preferred_time, install_id, locale, status (`new`/`contacted`/`visit_booked`/`negotiating`/`won`/`lost`), assigned_to, notes, timestamps                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `events`                    | id, type (`view`/`tour_open`/`save`/`share`/`call_tap`/`whatsapp_tap`), listing_id, install_id, created_at; unique per (type, listing, install, hour); partition by month when large                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `listing_scores`            | listing_id, hot_score, computed_at (job every 15 min, last 14 days, time-decayed)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `home_sections`             | id, type (`manual`/`hot`/`latest`/`saved_filter`), title_i18n, filter (jsonb), item_ids (manual), sort_order, is_active, max_items                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `areas`                     | id, parent_id, kind (`governorate`/`city`/`neighborhood`), name_i18n, aliases (text[]), search_text, boundary (geography Polygon, optional), centroid                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `staff`, sessions, accounts | from Better Auth + role column                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `audit_log`                 | actor_id, action, entity, entity_id, before (jsonb), after (jsonb), ip, at                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `settings`                  | key, value (jsonb): contact numbers, `minSupportedVersion` per platform, `usdToIqd` + updated_at, feature flags                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

Indexes: GIST on `listings.location`; partial indexes on `status = 'published'`; composite for common
filters (deal, payment, property_type, area_id, price_usd_cents); trigram GIN on `search_text`;
`events (listing_id, created_at)`.

**Listing status machine** (enforced in the domain):
`draft → in_review → published → (reserved ↔ published) → sold | rented → archived`;
`in_review → rejected → draft`; any → `archived` by Admin. `published` requires: title in ckb, both
prices valid, at least 5 ready photos, location, area, and an owner agreement document.
Sold/rented stay visible with a badge for 30 days, then `archived` by a job.

**Price rules** (domain): `our_price ≤ official_price`; both > 0; installments need down payment,
monthly amount and months (> 0) and `down + monthly × months ≥ our_price`; rent needs a period.
Every change writes `listing_prices`.

**Currency:** listings keep their currency. `price_usd_cents` is recomputed when the price or the
`usdToIqd` setting changes (job). The dashboard warns if `usdToIqd` is older than 7 days. Apps show the
listing's own currency.

## 7. Roles and permissions

| Action                       | Owner | Admin | Agent | Photographer  | Viewer |
| ---------------------------- | ----- | ----- | ----- | ------------- | ------ |
| View everything in dashboard | ✓     | ✓     | ✓     | ✓ (own tasks) | ✓      |
| Create/edit houses           | ✓     | ✓     | ✓     | –             | –      |
| Set prices                   | ✓     | ✓     | ✓     | –             | –      |
| Publish / archive            | ✓     | ✓     | –     | –             | –      |
| Upload media, build tours    | ✓     | ✓     | ✓     | ✓             | –      |
| Submissions and leads        | ✓     | ✓     | ✓     | –             | –      |
| Home sections, featured      | ✓     | ✓     | –     | –             | –      |
| Areas, settings              | ✓     | ✓     | –     | –             | –      |
| Team and roles               | ✓     | –     | –     | –             | –      |

Owner and Admin must use TOTP. Permissions are checked in use cases via a `can(actor, action, resource)`
policy, and covered by tests.

## 8. 360° pipeline

1. Dashboard asks `POST /v1/staff/media/uploads` → API creates a `media` row (`uploading`) and returns
   multipart signed URLs (15 min, content-type `image/jpeg|png|webp`, max 80 MB, key
   `raw/<listingId>/<mediaId>`).
2. Uppy uploads parts directly to R2; on completion the dashboard calls `…/complete`.
3. API enqueues `media.process`. Worker: verifies type by magic bytes, checks 2:1 ratio for panoramas,
   strips metadata by re-encoding, writes:
   - photos: AVIF + WebP + JPEG at 480/960/1600/2400 px wide, thumbhash
   - panoramas: `base` 2048×1024 JPEG (preview), `low` 4096 width, and equirectangular tiles
     (512 px tiles; e.g. 8192 width → 16×8; 16384 → 32×16 as a second level) for the
     Photo Sphere Viewer equirectangular tiles adapter
   - all under content-hashed keys (`public/…`), cache `immutable, max-age=31536000`
4. Tour editor (dashboard) places links/hotspots by clicking on the sphere (yaw/pitch from the viewer),
   sets each scene's start view, orders rooms, previews.
5. Publish → validation (every scene reachable from start, no link to itself, every scene ready) →
   `tours.version++` → public payload cached by `(tourId, version)`.
6. Viewer (`packages/tour-viewer`): loads base instantly, then tiles in view; smooth transition between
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
`hot`). Text search uses the normalized `search_text` (title, area names, aliases, code) with trigram
similarity. Map uses bbox + `ST_Intersects` on the public point (snapped when the location is hidden, so a shrinking box cannot find the exact place), returns compact pins `{id, lat, lng, price, currency}`;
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
  the store form must say so. The dashboard CSP must allow `tiles.openfreemap.org` (`connect-src`) and
  `worker-src blob:` for MapLibre GL JS.

## 11. Hosting, environments, delivery

| Part                                          | Where                                                                                                  |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| API, worker, Postgres, dashboard, (later) web | One VPS, 8 GB RAM (Hetzner), Docker Compose, Caddy for HTTPS                                           |
| Media                                         | Cloudflare R2 (`public` bucket behind a custom media domain + CDN; `private` bucket, no public access) |
| Backups                                       | pgBackRest → R2: nightly full + continuous WAL, 30-day retention                                       |
| DNS/CDN                                       | Cloudflare                                                                                             |
| Email                                         | Resend                                                                                                 |
| Errors                                        | Sentry                                                                                                 |
| Mobile builds                                 | EAS (free tier), local builds as fallback                                                              |

Environments: `local` (Docker: Postgres+PostGIS, MinIO, Mailpit), `staging` (same VPS, own database and
bucket, own subdomains), `production`. Deploys: GitHub Actions builds images to GHCR, then deploys over
SSH on merge to `main` (staging) and on tag `v*` (production). Migrations run as a one-off container
before the new version starts; they are backward compatible (expand → migrate → contract).

Domains (to confirm): `api.<domain>`, `admin.<domain>`, `media.<domain>`, later `<domain>` for web.

## 12. CI (GitHub Actions)

On every pull request: install (cached), `lint`, `typecheck`, `test` (Turbo affected), API integration
tests with Postgres service, dashboard Playwright on preview build, commit/PR message check
(`scripts/check-commit-message.mjs --range` and `--text`), gitleaks, dependency audit, layer-boundary
check, bundle size check for dashboard. Before each mobile release: Maestro flows on a preview build.

## 13. Quality targets

| Target                                | Limit                                                                              |
| ------------------------------------- | ---------------------------------------------------------------------------------- |
| Mobile cold start (mid-range Android) | < 2.5 s                                                                            |
| Animations and scrolling              | 60 fps on mid-range Android                                                        |
| Tour first view on 4G                 | < 1.5 s (base image)                                                               |
| Tour memory (mid-range Android)       | no crash after visiting 15 rooms                                                   |
| API p95                               | < 200 ms with 5,000 listings                                                       |
| Dashboard LCP (lab, mobile)           | < 2.5 s                                                                            |
| List photos                           | < 120 KB each                                                                      |
| Accessibility                         | VoiceOver/TalkBack usable, contrast 4.5:1, Dynamic Type up to XXL without clipping |

## 14. Test devices

- iPhone on iOS 26+ (glass) and one iPhone on an older iOS if available (fallback).
- A mid-range Android (for example Samsung Galaxy A-series), the main performance target.
- Dashboard: Chrome and Safari desktop; one phone width for quick checks.
