# Project memory

The working memory of this repo for coding agents. Read it at the start of every session.
Update it in every task's pull request and at the end of every iteration (see `CLAUDE.md`).

Keep it short and current: rewrite sections instead of piling up history. Under 300 lines.
Facts only. No secrets, keys, passwords or personal data.

## Where we are

- **Current iteration:** 0 — Foundations, design system and spikes
- **Last finished task:** Spike D (#14): dev and preview builds work from the workspace on both platforms
  (locally; cloud builds need an Expo account). The dashboard shell and kit (#9) merged before it
- **Next task:** spikes A–C (#11–#13) need a real iPhone and a mid-range Android. Spike B is built and
  measured on the emulator and simulator (branch `feat/i0-spike-b-tour`, numbers in `DECISIONS.md`); it passes
  only after the real-phone check. Also open: a first-launch intro (proposed, waiting on the owner's OK)
- **Waiting on the owner:** install the free Renovate app on the repo (https://github.com/apps/renovate).
  Until then `renovate.json` does nothing

## Iteration summaries

<!-- One short block per finished iteration, newest first:
### Iteration N (v0.N.0, YYYY-MM-DD)
- What was built (3–5 bullets)
- Review rounds at the end and what they fixed
- Anything left for later (with issue links)
-->

## Things learned (gotchas)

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

<!-- Facts that would save the next session time. Each line: date, what, where.
Example: 2026-12-28 — Expo X needs Y in app.config.ts, or the iOS build fails (apps/mobile/app.config.ts). -->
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
- 2026-12-21: with `CI` set, the dashboard's Playwright only starts the existing `.next` build (CI builds in
  its own step). Locally, run `pnpm e2e` without `CI`, or the tests check a stale build.
- 2026-12-21: the mobile app bundles the tour viewer page from `packages/tour-viewer/dist`. Build it before
  any native build, or Metro cannot find `@uplink/tour-viewer/webview-html`. `pnpm viewer` in `apps/mobile`
  (also run by its `dev`, `ios` and `android` scripts) follows `EXPO_PUBLIC_SHOW_KIT`: with `=1` a team page
  that also loads the test panoramas over local http, without it a store page (https only). A team page in
  a build without the kit refuses to start (`unsafePage`). The EAS pre-install step must build the store
  page (`pnpm viewer` without the flag) before store builds.
- 2026-12-21: the viewer page is an 820 KB string in the app bundle. Measure its cost on cold start on the
  mid-range Android before the tour ships.
- 2026-12-21: `WebView` types turn into "no props" under our strict settings. Write `<WebView<object> …>` and
  `useRef<WebView<object>>`.
- 2026-12-21: Android release builds block plain http, also inside the WebView. Team builds
  (`EXPO_PUBLIC_SHOW_KIT=1`) allow it for this computer only (`local-cleartext.config.ts`); run `expo prebuild`
  after changing that env.
- 2026-12-21: a WebView page loaded from a string has no origin, so web storage throws and Photo Sphere Viewer
  shows "no WebGL". `TourView` gives the page the media host as `baseUrl`. `originWhitelist` is `['*']` and
  `onShouldStartLoadWithRequest` refuses everything but the page: react-native-webview 14 matches the list
  by prefix and opens unlisted origins in the browser before asking.
- 2026-12-21: Reanimated's `useReducedMotion` reads the setting once at startup. Use `useReduceMotion` from
  `src/lib/reduce-motion.ts`, which follows changes.
- 2026-12-21: known limit of the tour spike: after a reload (restart, new language or setting) the room opens
  at its start direction, not where the visitor was looking.
- 2026-12-21: the viewer container must stay `dir="ltr"`: doors are placed from the start edge and land off
  screen in right-to-left. Each name uses `dir="auto"`.
- 2026-12-21: Photo Sphere Viewer needs WebGL 2. On Android, read memory per process: the app's own viewer page
  is the `sandboxed_process` whose record ends in the app's `u0a<id>i<n>`; other apps have their own.
- 2026-12-21: the tour spike needs its test panoramas: `pnpm --filter @uplink/tour-viewer test-tour` (makes them,
  git-ignored), then `serve-test-tour` (port 8790, or `TEST_TOUR_PORT`) and on Android
  `adb reverse tcp:8790 tcp:8790`. The app reads them from `EXPO_PUBLIC_TOUR_SPIKE_URL` (default
  `http://127.0.0.1:8790`). A real iPhone cannot load them yet: the server listens on this computer only and
  http is allowed only for local addresses. The real-phone check needs the panoramas on https.
- 2026-12-21: on Android, kill the app's viewer page to test recovery: `adb shell kill <pid>` of the
  `sandboxed_process` whose record ends in the app's `u0a<id>i<n>`. The app must stay open and show the same
  room again with small tiles. A WebView whose page died must never be used again (`TourView` remounts it).

## Conventions agreed during the work

<!-- Small decisions not big enough for DECISIONS.md: naming, folder patterns, test helpers. -->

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
- Mobile colors come from `useTheme()` or `createStyles(({ color }) => …)` in `src/lib/theme`, never from
  `themes.dark` directly: both modes must work. `e2e/appearance.yaml` checks the switch.
- In CSS, dark is the default and `data-theme="light"` on `<html>` turns on light.
- Dashboard: the kit is at `/kit` in development and in builds with `NEXT_PUBLIC_SHOW_KIT=1`. `pnpm e2e` builds
  it and runs Playwright at 1440 px and 390 px, with an accessibility scan in every language and theme.
- Dashboard: language and theme live in the `locale` and `theme` cookies; the server functions in
  `src/lib/save-preferences.ts` check every value.
- Prices come ready from the API (`Price` in `src/ui/price.ts`), savings included. The app never works
  them out.
- Mobile: all text goes through `AppText`, and every language change goes through `changeLocale`.
- Shared packages export TypeScript source (`./src/index.ts`); only apps have a build step.
- Shared tool versions live in the pnpm catalog. Each package has its own `eslint.config.mjs` that
  picks rule sets from `@uplink/config/eslint`.
- App features import each other only through the feature's `index.ts`.
- The GitHub repo is public. Commits use the owner's GitHub no-reply email.
- Contact phone, WhatsApp and email are the same as the Uplink website (`src/content/site.ts` in the
  `uplink-studio` repo). They go in the `settings` table, never in code or docs.
- Product rules from the owner (details in PLAN §9 and DESIGN): one city at a time from the customer's
  location, types are house, apartment and farm, light and dark mode, and every state on every screen.

## Open questions

- Domain for API, dashboard, media (owner): none bought yet, the website is still on its free
  `pages.dev` address. Needed by Iteration 2 (staging).
