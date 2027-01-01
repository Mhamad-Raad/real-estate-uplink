# Iterations

Rules: one iteration at a time, in order. Each iteration = one GitHub milestone, one issue per task, one
branch + PR per task, tag `v0.<N>.0` when done. Gates need the owner's explicit OK in chat.
Tick items here in the PR that finishes them.

Estimates are working days for one developer with coding agents.

## How every task and every iteration ends (applies to all iterations below)

**Every task:**

1. Create the issue's branch from an up-to-date `main` (`git switch main && git pull`, then
   `git switch -c feat/i<N>-<short-name>`).
2. Work in small Conventional Commits. Messages never mention Claude, AI or any tool.
3. Before pushing: run `pnpm lint`, `pnpm typecheck`, `pnpm test`, then the **senior review loop**
   from `CLAUDE.md`. Fix everything found, review again from scratch, repeat until a pass is clean.
4. Update `docs/MEMORY.md` ("Where we are", gotchas, conventions) and tick the task here, in the
   same branch.
5. Push the branch (`git push -u origin <branch>`), open a PR with the template (`gh pr create`),
   list the review rounds in it, and link the issue (`Closes #<n>`).
6. Wait for green CI. Fix any failure on the same branch, then review again.
7. Squash merge (`gh pr merge --squash --delete-branch`), then pull `main`.

**Every iteration, after its last task is merged:**

1. **Iteration review:** review all the work of the iteration together, as a senior engineer, against
   its checklist and "Done when". Also run the `senior-reviewer` agent on the full iteration
   (`git diff v0.<N-1>.0...main`; for Iteration 0, the whole repo).
2. Fix every finding on `fix/i<N>-review-<short-name>` branches, through PRs, with the same task steps.
3. Review again from scratch until a full pass finds nothing (at most 3 rounds, then report what is
   left to the owner).
4. Update `docs/MEMORY.md` with the iteration summary and the next iteration and task (in a
   `docs/i<N>-memory` PR), tick the items here, close the milestone, tag `v0.<N>.0`, publish the
   release notes.
5. If the iteration has a gate, stop and ask the owner. Do not start the next iteration without his OK.

---

## Iteration 0: Foundations, design system and spikes (6–8 days) — UI

- [x] Repo: first commit and push (see CLAUDE.md "First-time setup").
- [x] Monorepo: pnpm workspaces, Turborepo, Node 24 (`.nvmrc`), shared `packages/config`
      (ESLint flat config with layer boundaries and logical-CSS rule, tsconfig bases, Prettier).
- [x] Git hooks (lefthook): `commit-msg` → `scripts/check-commit-message.mjs`; `pre-commit` → lint-staged.
- [x] GitHub: Actions workflow (lint, typecheck, test, message check, gitleaks, audit), PR template,
      branch protection on `main`, Renovate, milestones for Iterations 0–8.
- [x] App name: **Uplink Real Estate**. Bundle ID / package name: `com.uplinkstudio.realestate` for both
      (approved by the owner; never changes after upload).
- [x] `packages/design-tokens`: all tokens from `docs/DESIGN.md` (TS + CSS variables + Tailwind preset).
- [x] Fonts in both apps: Space Grotesk, JetBrains Mono, Vazirmatn; verify Kurdish letters ڕ ڵ ێ ۆ ە.
- [x] `packages/i18n`: ckb (default), ar, en message files; formatters with `-u-nu-latn`; phone
      normalizer; search text normalizer; tests for all of them.
- [x] `apps/mobile`: Expo (latest stable SDK), Expo Router with native tabs, dev builds for iOS and Android,
      language picker on first launch with RTL restart.
- [x] Mobile UI kit (`src/ui`): Glass, Button (primary/secondary/ghost, loading), IconButton, Chip,
      SegmentedControl, RangeSlider, TextField, PhoneField, Card, ListingCard (large/compact), PriceTag,
      SavingsChip, Badge360, Sheet, TopBar (glass on scroll), Skeleton, EmptyState, ErrorState,
      OfflineBanner, Toast, LogoGridLoader. Each with RTL and Reduce Motion/Transparency handling.
- [x] Light and dark mode: a light set of tokens with the same contrast tests, every mobile component in
      both, follows the phone by default with a choice in Settings (system, light, dark).
- [x] `apps/dashboard`: Next.js 16, Tailwind preset, light and dark, shadcn/ui restyled; shell (sidebar, top bar,
      language switch, account menu); kit: Table, form fields, Dialog, Sheet, Tabs, Badge, Toast,
      EmptyState, ErrorState, Skeleton.
- [x] A "kit" screen in each app showing every component in all three languages, light and dark.
- [x] **Spike A — glass:** Liquid Glass on an iOS 26 iPhone; fallback on a mid-range Android at 60 fps
      while scrolling a photo list. Record results in `DECISIONS.md`.
- [x] **Spike B — tour:** `packages/tour-viewer` prototype in a WebView on the mid-range Android:
      tiled pano, 10 room changes, memory stable, transition smooth. Record results.
- [x] **Spike C — maps:** dark style on Slemani and Erbil; street and label quality; pin clustering
      with 500 pins at 60 fps. Record results.
- [x] **Spike D — monorepo:** Expo builds (dev + preview) from the pnpm workspace on both platforms.
      Passed locally on 2026-12-21; cloud builds wait for an Expo account (see `DECISIONS.md`).
- Spikes A–C passed on the iPhone simulator and the Android emulator (release builds, Maestro flows). The
  owner decided on 2026-12-22 not to install on phones until there are real screens, so their real-phone
  measurements and Gate 0 moved to the end of Iteration 1 (see `DECISIONS.md`).
- **Done when:** both kits run on the iPhone simulator and the Android emulator in ckb/ar/en, and spikes
  A–D pass there.
- **Gate 0:** moved to the end of Iteration 1 (owner decision, 2026-12-22).

## Iteration 1: Every screen with sample data (12–16 days) — UI

- [x] `packages/contracts`: schemas for listing (public + staff), filters, home sections, tour
      (scenes, links, hotspots), submission, lead, area, settings/app-config, errors, pagination.
      Factories for sample data built from these schemas.
- [ ] Sample content: 20 sample listings (owner provides 2–3 real houses with 360° photos; the rest
      use placeholder photos clearly marked as samples).
- [ ] Mobile screens, in light and dark (all states: loading with skeletons, empty, error with retry,
      success, offline, update-required):
  - [x] Splash animation (logo grid) and language picker
  - [x] Intro: three screens after the language (360° tours, price through us, contact only us), skip and
        next, shown once
  - [x] City: location question with the reason, picking by hand, switching city on Home
  - [x] Home: search bar, quick chips, Featured carousel, Hot row, Latest list
  - [x] Search + filters sheet (deal, payment, area, price, down payment, monthly, rent period,
        type (house, apartment, farm), rooms, baths, size, furnished, features, has tour, sort)
  - [x] Results list ↔ map toggle; map with dark style, solid price pins, clusters, bottom sheet
  - [x] House page: gallery, Walk inside, prices + savings, installment plan, facts, description,
        features, map, code, similar houses, sticky contact bar
  - [x] 360° tour: full screen, glass controls, room list, door markers, info points, gyro toggle
  - [x] Contact sheet: call, WhatsApp (prefilled message with code), call-back form
  - [x] Saved houses
  - [x] List your house: multi-step form, photo picker, consent, success screen with reference
  - [x] Settings, About, Privacy, Terms
- [x] Mobile "oomph": splash, carousel parallax, card → page transition, pull-to-stretch header, door
      opening into the tour, room-to-room zoom, haptics.
- [x] Dashboard screens (sample adapter): Login + TOTP, Overview, Houses table, House editor (all tabs),
      Tour editor (place links and info points, set start view, reorder rooms, preview), Submissions,
      Leads board, Home sections, Areas, Team, Settings, Activity log.
- [x] Dashboard speed in CI: LCP under 2.5 s (lab, mobile) and a bundle size budget per route (#49).
- [ ] Preview builds shared with the owner (TestFlight + Android internal testing link).
- [ ] Real-phone checks moved from Iteration 0: spikes A–C on a real iOS 26 iPhone and a mid-range
      Android (glass fps, tour memory and room changes, map fps with 500 pins, Sorani labels), numbers in
      `DECISIONS.md`. If one fails, stop and propose a plan change.
- **Done when:** every screen is clickable end to end in three languages on both phones and in the
  dashboard, with no layout breaks in RTL.
- **Gate 1:** the owner approves every screen on his own phone (this includes the old Gate 0, the look).

## Iteration 2: Backend foundation (6–8 days)

- [x] `apps/api` skeleton: Hono, composition roots (HTTP + worker), env schema, error mapper,
      request id, Pino, health/readiness endpoints, OpenAPI at `/v1/docs` (staff only in production).
- [x] `packages/db`: Drizzle schema for all tables in PLAN §6, migrations, seed from the Iteration 1
      factories; PostGIS + pg_trgm extensions.
- [x] Auth: Better Auth (email + password, sessions, roles, TOTP), lockout, password reset email.
- [x] Permission policy `can()` + tests for the role matrix.
- [x] Audit log, rate limiting (Postgres store), idempotency keys.
- [x] Areas and settings modules; `GET /v1/public/app-config` (contact numbers, min versions, flags,
      cities).
- [x] Exchange-rate setting with "last updated".
- [x] `packages/api-client` generated/typed from contracts; dashboard login + areas wired to real API.
- [x] Local Docker (Postgres/PostGIS, MinIO, Mailpit); pgBackRest backups (to MinIO locally) and one
      restore test (`pnpm db:backup`, `pnpm db:restore-test`).
- [ ] Staging on the VPS with Caddy and HTTPS; pgBackRest to R2 (files ready in `infra/staging`, waiting for
      the hosting). Backup alerts are built (#84).
- **Done when:** the dashboard logs in on staging and manages areas from the real database; CI runs API
  integration tests.

## Iteration 3: Houses and photos (7–9 days)

- [x] Listings domain: entity, value objects, status machine, price rules, publish requirements.
- [x] Use cases: create, update (with version), set prices (history), change status, feature/unfeature.
      Postgres adapters (migration 0006) and staff routes under `/v1/staff/listings` are in too; the
      dashboard still runs on sample data (next item).
- [x] Media: multipart signed uploads, completion, worker jobs (photos: variants + thumbhash;
      panoramas: base, low, tiles), magic-byte check, re-encode, failure handling and retry.
      API and worker; the dashboard upload comes with the dashboard task.
- [x] Owner agreement document upload (private).
- [x] Dashboard: Houses table and editor on real data; photo upload and ordering; agreement upload.
- [x] Public endpoints: list (one city, filters, sort, cursor), map pins (bbox), detail, similar; normalized text
      search; approximate location handling.
- [x] Private-field tests on every public endpoint.
- **Done when:** an agent creates and publishes a full house on staging; the public API returns it
  correctly with no private fields.

## Iteration 4: 360° tours end to end (6–8 days)

- [x] Tours module: scenes, links, hotspots, start view, validation, publish with version.
- [ ] Import of a Pano2VR output folder from the dashboard (#101): API and worker done, page in its own pull
      request.
- [ ] `packages/tour-viewer` final: tiles adapter, transitions, gyroscope, door markers, room list,
      info points, low-memory mode, no-WebGL gallery fallback, typed bridge for the WebView.
- [ ] Dashboard tour editor on real data; preview identical to mobile.
- [ ] Mobile tour screen on real data (staging).
- **Done when:** the photographer builds a 6–10 room tour in under 20 minutes and it plays smoothly on
  the mid-range Android.
- **Gate 2:** the owner approves the first real house tour on his phone.

## Iteration 5: Mobile app on real data (7–9 days)

- [ ] Replace the mock repository with `packages/api-client` everywhere; remove mocks from the build.
- [ ] Home sections, search + filters, results, map pins, house page, similar houses, tour.
- [ ] Contact: call, WhatsApp (prefilled with code), call-back form → leads; tap events.
- [ ] Events batching (view, tour open, save, share, taps) with install id.
- [ ] Offline cache (persisted queries), retries, version gate, Share button (title, code, store link).
- [ ] Sentry; EAS Update channel for preview.
- **Done when:** the preview build runs only on staging data, and no sample data ships in it.

## Iteration 6: Submissions, leads and featured (6–8 days)

- [ ] Submissions: app form → API (idempotent, rate-limited), private photo uploads, reference number.
- [ ] Dashboard Submissions inbox: assign, contact, plan visit, reject with reason, convert to draft
      house (copies fields and photos).
- [ ] Leads board: statuses, assignee, notes, filters; lead detail with house and history.
- [ ] Alerts: Telegram + email for new lead, new submission, failed job.
- [ ] Hot score job; Home sections manager on real data; featured order and end dates; job that ends
      expired features and archives sold/rented after 30 days.
- **Done when:** a submission goes from a phone to a live, featured house with no manual database work.

## Iteration 7: Hardening (5–7 days)

- [ ] Security review with the `senior-reviewer` agent across all modules + the checklist in PLAN §10;
      fix all findings; review again until clean.
- [ ] Load test: 5,000 listings, list/map/detail p95 < 200 ms; add indexes where needed.
- [ ] Mobile performance on the mid-range Android: cold start, scrolling, tour memory over 15 rooms.
- [ ] Accessibility pass: VoiceOver, TalkBack, Dynamic Type, contrast on glass, Reduce Motion and
      Reduce Transparency.
- [ ] Native Kurdish and Arabic readers review every screen; fix copy and layout.
- [ ] Restore drill from backup to a fresh server; write the runbook.
- **Done when:** no open blocker or should-fix findings; every target in PLAN §13 is met.
- **Gate 3:** the owner approves the security and quality report.

## Iteration 8: Beta and store launch (8–12 days, includes store review)

- [ ] Privacy policy and terms in three languages (hosted pages), linked in the app and the stores.
- [ ] Store assets: icon, screenshots (ckb, ar, en), descriptions, keywords; App Store privacy
      details and Google Play data safety form.
- [ ] Production environment, domains, real contact numbers, `minSupportedVersion` set.
- [ ] 10–20 real houses with tours published.
- [ ] Closed beta (TestFlight + Play closed testing) with 10–20 people for one week; fix findings.
- [ ] CI fails on any `[PLACEHOLDER: …]`.
- [ ] Submit to App Store and Google Play; respond to review.
- **Gate 4:** the owner says go. Tag `v1.0.0`.

## Iteration 9: Share pages and web tours (4–6 days)

- [ ] `apps/web` (Next.js): public house page with the tour, Open Graph images, three languages, fast.
- [ ] Universal links (iOS) and App Links (Android): `apple-app-site-association`, `assetlinks.json`;
      shared link opens the app if installed, the web page if not.
- [ ] App Share button switches to the web link.
- **Done when:** a shared link shows a rich preview on WhatsApp/Facebook and opens the tour anywhere.

## Iteration 10: Growth (backlog, ordered by the owner after launch)

- User accounts with phone OTP (then account deletion in-app, required by the stores), saved searches,
  push notifications.
- Book a visit; installment calculator; compare houses.
- Floor plan and mini-map in tours; 360° video.
- Owner portal (views and leads of their house).
- The Uplink portfolio website.
