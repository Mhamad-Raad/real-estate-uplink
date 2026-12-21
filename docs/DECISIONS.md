# Decisions

One line per decision or dependency: date, what, why, alternatives. Newest first.
Agents add a line whenever they add a dependency or the owner agrees to change the plan.

| Date | Decision | Why | Alternatives considered |
| --- | --- | --- | --- |
| 2026-12-21 | When the viewer page dies (Android renderer gone, iOS content process ended) or loses its WebGL context, `TourView` mounts a new WebView in low-memory mode (4096 px tiles at most) at the same room; after 2 restarts in a row without a room shown it shows the error state (the count starts over when a room arrives, so recoveries hours apart never end the tour) | A WebView whose page process died cannot be used again on Android and crashes the app if reused. React Native's memory warning exists on iOS only, where it switches to small tiles in place; on Android a dead page or lost context is the memory signal. Starting low-RAM phones in low-memory mode would need `expo-device` and waits for the real-phone numbers | Reloading the same WebView (crashes), `expo-device` total memory now |
| 2026-12-21 | The viewer page allows only its own script, by sha256 hash computed at build time, plus `base-uri 'none'` and `form-action 'none'`. Plain http to this computer is in the page policy only in team builds (`EXPO_PUBLIC_SHOW_KIT=1` or `--mode team`); the build also exports `allowsLocalMedia`, and `TourView` refuses a team page in a build without the kit | No other script can run in the page, even if a name slipped through as HTML | `'unsafe-inline'` scripts, one policy for every build |
| 2026-12-21 | Tour media URLs: https only (http only for localhost, 127.0.0.1, 10.0.2.2), printable ASCII, no user name or password, at most 512 characters; the tiles folder has no query or hash. The bridge message limit (about 1 MB) is worked out from the tour limits | Every valid tour fits through the bridge, and nothing else does | A fixed 256 KB limit (rejected valid tours) |
| 2026-12-21 | Spike B, first part (emulator and simulator only; not passed yet) | `packages/tour-viewer` runs in a WebView in release builds on both platforms: tiled panoramas (2048 px base, then 512 px tiles), doors as a pulsing ring with the next room's name, 10 automatic room changes. Android emulator (API 35, 2.5 GB RAM, WebView 124): app 136 MB PSS before the tour, 209 MB app + 83 MB viewer page after loading, 213 MB + 97 MB after 10 changes; the viewer page peaked at 99 MB and stayed between 91 and 99 MB from the third change, so memory levels off instead of growing. Each change took 1.05–1.24 s (0.9 s crossfade included); iOS simulator 0.95–1.22 s. The crossfade goes from the blurred base to sharp tiles without a black frame. The emulator draws at about 24 frames a second (median frame 42 ms, 20 % janky): it has no real GPU, so smoothness and memory still need a real mid-range Android, and the default view only loads the 4096 px level (the 8192 level loads on zoom) | Pannellum or Marzipano if the real phone is too slow; a native viewer as the last step |
| 2026-12-21 | zod (pnpm catalog) in a new `packages/contracts`; its first schemas are the tour and the viewer bridge | The plan's one place for shapes, checked on both sides of every boundary | Hand-written types, valibot |
| 2026-12-21 | Photo Sphere Viewer 5.15 packages: core, equirectangular tiles adapter, virtual tour, markers (versions pinned together, as the plugins require) | The viewer chosen in the plan; doors are virtual tour links drawn as our own pulsing ring with the next room's name | Own three.js viewer |
| 2026-12-21 | vite + vite-plugin-singlefile build the viewer page; the build also writes it as a JS module (`@uplink/tour-viewer/webview-html`) that Metro bundles | One file with no loose assets, works offline, versioned with the app; no file system or asset module needed to read it | expo-asset + expo-file-system to read an `.html` asset, a page hosted online |
| 2026-12-21 | react-native-webview 14 (via `expo install`) | Expo's supported WebView; the tour runs in it | A native 3D view (plan) |
| 2026-12-21 | sharp (dev only, in `packages/tour-viewer`) for the made-up test panoramas | Fast, cuts 8192 px images into tiles in seconds; also what the media worker will likely use | ImageMagick (system install), canvas |
| 2026-12-21 | jsdom (dev only) in `packages/tour-viewer` tests | The door and info point elements need a DOM to test that names stay text | happy-dom |
| 2026-12-21 | App → viewer commands go through `injectJavaScript` calling `window.uplinkTour.receive(json)`; the viewer sends a `ready` message before it can take `load` | Same on both platforms, the message is a JSON string literal so it cannot run as code; `ready` avoids sending before the page listens | WebView `postMessage` (differs between platforms) |
| 2026-12-21 | Team builds (`EXPO_PUBLIC_SHOW_KIT=1`) allow plain http to localhost, 127.0.0.1 and 10.0.2.2 on Android (`local-cleartext.config.ts`); their debug builds allow http everywhere, as Metro needs. Other builds remove what a team build left in the native project | Release builds block http, and the spike's test panoramas come from this computer; store builds do not get it, even without `prebuild --clean` | Allowing http everywhere, an https dev server with its own certificate |
| 2026-12-20 | expo-glass-effect, expo-blur | Liquid Glass on iOS 26, blur on older iOS, one `Glass` component over both | Blur everywhere |
| 2026-12-20 | expo-image, expo-haptics, expo-network | Cached photos with fade-in, touch feedback, offline banner; all maintained with Expo | React Native Image, NetInfo |
| 2026-12-20 | Own SegmentedControl, not the native one from `@expo/ui` | The native one cannot use our fonts or our accent on iOS | `@expo/ui` |
| 2026-12-20 | Sheets are routes with the system form sheet | Real system sheet with glass, drag and back gesture for free | A sheet library |
| 2026-12-20 | Three sample house photos from Unsplash in `apps/mobile/assets/samples` (free licence) | The kit and sample screens need real photos under the glass; removed before launch | Drawn placeholders |
| 2026-12-20 | `@expo-google-fonts/*` for the font files, built in with expo-font | Right at the first frame, no loading flash; versioned like any dependency | Font files copied into the repo, loading at runtime |
| 2026-12-20 | fontkit (tests only) | Proves the fonts contain every letter in our messages | Checking by eye |
| 2026-12-20 | Expo SDK 58 with dev client; native folders are generated, not committed | Config in one file, easy upgrades | Committed `ios/` and `android/` |
| 2026-12-20 | react-native-mmkv (with react-native-nitro-modules) | The language must be known before the first frame, so reading has to be instant | AsyncStorage (async) |
| 2026-12-20 | react-i18next, expo-localization | React binding for i18next; the phone's language on first launch | Own context |
| 2026-12-20 | eslint-plugin-react-hooks | Hook rules, including those the React Compiler needs | None |
| 2026-12-20 | Jest with jest-expo, React Native Testing Library; Maestro for journeys | What Expo supports and documents | Detox |
| 2026-12-20 | i18next for messages in both apps | One message format and one set of files for mobile and dashboard, typed keys, Arabic plurals | next-intl (web only), FormatJS |
| 2026-12-20 | Own small formatters for money, dates and phone numbers | Same result on every phone; built-in Kurdish data is incomplete | Intl locale data, libphonenumber-js (large) |
| 2026-12-20 | The Tailwind preset is a generated CSS theme file | Tailwind 4 is configured in CSS; one TypeScript source feeds both apps | JavaScript preset (Tailwind 3 style) |
| 2026-12-20 | gitleaks from its official container, pinned by digest | Same scanner, no third-party action or licence key | gitleaks-action |
| 2026-12-20 | Renovate, one grouped pull request a week, 3-day minimum release age | Little noise; new releases get time to be found bad | Dependabot |
| 2026-12-20 | lefthook + lint-staged for git hooks | Fast, one small config file; checks only staged files | husky (needs a script per hook) |
| 2026-12-20 | TypeScript 6.0 for now, not 7 | typescript-eslint does not support 7 yet, and typed lint rules matter more | TypeScript 7 without typed linting |
| 2026-12-20 | ESLint + typescript-eslint + eslint-config-prettier, `@eslint/js`, `globals` | Type-aware strict rules; Prettier owns formatting | Biome (no layer or type-aware parity) |
| 2026-12-20 | eslint-plugin-boundaries + eslint-import-resolver-typescript | Enforces the API and app layers in the editor and CI | dependency-cruiser (separate run, no editor feedback) |
| 2026-12-20 | Own small lint rule for left/right styling | Covers class names and React Native styles in one place | eslint-plugin-better-tailwindcss (web only) |
| 2026-12-20 | Vitest for packages, API and dashboard | Fast, runs TypeScript directly | Jest (kept for mobile only) |
| 2026-12-20 | Bundle ID and package name: `com.uplinkstudio.realestate` (owner approved) | Permanent after the first store upload; matches the studio name | None |
| 2026-12-20 | Owner submission photos go to a private bucket; public only after staff approval | Anonymous uploads can be abused | Public bucket with moderation after the fact |
| 2026-12-20 | The app shows one city at a time, picked from the customer's location or by hand (owner) | People look for a home where they are; location stays on the phone | All cities mixed, city as a filter only |
| 2026-12-20 | Property types for now: house, apartment, farm (owner) | What we sell first | A longer list with empty categories |
| 2026-12-20 | Dashboard components written on `radix-ui` in the shadcn way (cva, clsx, tailwind-merge), not generated | Our theme clears Tailwind's colors and needs logical sides; generated code would need rewriting anyway | shadcn CLI output, MUI |
| 2026-12-20 | `lucide-react` icons, `sonner` toasts in the dashboard | Small, accessible, right-to-left aware | Heroicons, react-hot-toast |
| 2026-12-20 | Dashboard fonts through `next/font/google` | Self-hosted at build time, preloaded, no package to add | `@fontsource` packages |
| 2026-12-20 | Dashboard language and theme are kept in cookies and read on the server | The page arrives in the right language, direction and theme, with no flash | localStorage with a script before paint |
| 2026-12-20 | Playwright with `@axe-core/playwright` for the dashboard; Vitest with jsdom, Testing Library and `@vitejs/plugin-react` (JSX in tests) for components | Real-browser flows plus automatic accessibility and contrast checks in every language and theme | Cypress |
| 2026-12-20 | `@next/eslint-plugin-next` (core web vitals rules), `server-only` | Next's own lint rules; server code fails to build if a client file imports it | Full `eslint-config-next` (duplicates our React rules) |
| 2026-12-20 | i18next and react-i18next versions live in the pnpm catalog | Two copies clash in types | Per-package versions |
| 2026-12-20 | In light mode the accent is the deeper brand purple `#6D28D9` | The dark-mode violet `#A78BFA` is below 4.5:1 on white | Same accent in both modes |
| 2026-12-20 | Light and dark mode before launch, in Iteration 0 (owner) | Every screen is built on the kit, so it must know both from the start | Dark only, light after launch |
| 2026-12-20 | Listings keep their currency; filters use a USD value from a staff-set exchange rate | Mixed USD/IQD listings must filter on one range | USD only (owner chose both, 2026-12-20) |
| 2026-12-20 | pgBackRest with continuous WAL to R2 | Nightly dumps could lose a day of leads | Nightly `pg_dump` only; managed Postgres |
| 2026-12-20 | One 8 GB VPS (Hetzner) for API, worker, Postgres, dashboard | Fits budget; 8 GB so 16K panorama tiling never runs out of memory | 4 GB VPS; managed services (more cost) |
| 2026-12-20 | pg-boss for jobs | Queue lives in Postgres: one less service | BullMQ + Redis |
| 2026-12-20 | Better Auth for staff auth | Sessions, roles, TOTP, Drizzle adapter, works with Hono | Lucia (deprecated), custom auth, Clerk (cost) |
| 2026-12-20 | Hono + `@hono/zod-openapi` for the API | Small, fast, typed; OpenAPI from the same Zod schemas | NestJS (heavier), Fastify |
| 2026-12-20 | PostgreSQL + PostGIS + Drizzle | Map and distance queries built in; typed SQL | Supabase, Prisma |
| 2026-12-20 | Cloudflare R2 for media | No egress fees for heavy 360° tiles | Supabase Storage, S3 |
| 2026-12-20 | Photo Sphere Viewer (equirectangular tiles adapter) in `packages/tour-viewer` | Free (MIT), tiled loading, markers and plugins, one viewer for app, dashboard and web | Pannellum, Marzipano, krpano / Pano2VR (paid, export-based) |
| 2026-12-20 | Tour in a WebView inside the mobile app | Same viewer everywhere; WebGL in WebView is mature | Native 3D view (much more work) |
| 2026-12-20 | Expo + Expo Router; `expo-glass-effect` with `expo-blur` fallback | Real iOS Liquid Glass with one codebase for iOS and Android | Flutter (no native Liquid Glass), Swift + Kotlin (two codebases) |
| 2026-12-20 | Next.js 16 for the dashboard | Same stack as the Uplink website | Vite SPA |
| 2026-12-20 | pnpm + Turborepo monorepo | Shared contracts, tokens, i18n, viewer; one CI | Separate repos |
| 2026-12-21 | Spike D passed: Expo dev and preview builds work from the pnpm workspace | Debug dev-client builds on the iPhone simulator and the Android emulator load their code from Metro run in `apps/mobile`; release builds run the Maestro kit flows on both. Builds are local (`expo run:*`) until an Expo account exists for EAS cloud builds | EAS cloud builds now (needs the owner's Expo account), a separate non-workspace app folder |
| 2026-12-21 | App icon and brand mark: the Uplink 3×3 grid inside a thin house outline (owner's pick, "4B") | Says "Uplink" and "house" at once; chosen by the owner from 13 drafts | Grid with a roof, tile house, roof-only, outline built from tiles, 360° ring |
