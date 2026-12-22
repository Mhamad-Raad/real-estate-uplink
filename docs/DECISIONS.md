# Decisions

One line per decision or dependency: date, what, why, alternatives. Newest first.
Agents add a line whenever they add a dependency or the owner agrees to change the plan.

| Date | Decision | Why | Alternatives considered |
| --- | --- | --- | --- |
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
| 2026-12-21 | A three-screen intro on first launch, after the language (360° tours, price through us, contact only us) | The owner asked for onboarding; it shows the three reasons to use us before the location question | No intro (language and city only), a single welcome screen |
| 2026-12-21 | Maps: `@maplibre/maplibre-react-native` (v11) with its Expo config plugin, instead of `react-native-maps` with Google. Replaces the mobile Maps row in `PLAN.md` (owner: no paid map for now) | Free and open source; draws vector maps on the phone in our own style; pins and clusters are drawn by the map itself, so hundreds of pins need no views; works with any tile source | `react-native-maps` with Google (paid after the free quota, needs a key and a billing account), `expo-maps` (Google on Android, Apple Maps on iOS: two looks, no own dark style on iOS) |
| 2026-12-21 | Map tiles and fonts from the public OpenFreeMap server, drawn with our own style built from the design tokens | Free, no key, no account, commercial use allowed; OpenStreetMap data in the OpenMapTiles format; its fonts have Arabic-script letters. Whether the map joins Sorani letters that have no Arabic presentation forms (ێ, ڵ, ڕ, ۆ, ە) is checked in the device run. Its own dark style does not use our colours. No uptime promise, so we keep the tile address in one place | MapTiler or Stadia (free tiers need a key and have limits), Google Maps (paid), our own Protomaps file on R2 (later, if we outgrow OpenFreeMap or it stops) |
| 2026-12-21 | Map clusters from the map library's own GeoJSON clustering; price pins are one distance-field image tinted with token colours | Clustering runs natively with no extra package; one pin image serves both modes and every screen density | supercluster in JavaScript with a view per pin (slower), one image per mode. Pins drawn by the map cannot blur, so they are solid pills, not the glass pins in `DESIGN.md` |
| 2026-12-21 | `@types/geojson` (dev) | Types for the GeoJSON the map takes; the map library expects it | None |
| 2026-12-21 | Android: exact location (`ACCESS_FINE_LOCATION`) is removed from the app, although the map library asks for it | The plan uses approximate location only; asking for more hurts trust and the store privacy form | Keeping the library's request |
| 2026-12-22 | The owner asked for a free map: the app and the dashboard both use MapLibre (React Native in the app, GL JS in the dashboard) with OpenFreeMap tiles and one shared style. `PLAN.md` Maps rows and `DESIGN.md` pins updated | No map bill, no key, one look on phone and web; Google Maps would charge per map load once past the free quota | Google Maps on both (paid), Google on the dashboard only (two looks, still a bill) |
