# real-estate-uplink: rules for coding agents

## What this project is

**Uplink Real Estate**: a house sale and rent app for Slemani and Erbil, built by **Uplink Studio**
(owner: Mhamad Raad).
Its main selling point is a **walk-through 360° tour** of every house. Customers contact only us, and
get a lower "price through us" than the official price.

One monorepo holds three apps:

| App | Folder | What it is |
| --- | --- | --- |
| Mobile | `apps/mobile` | Expo app for iOS and Android. The product. |
| Dashboard | `apps/dashboard` | Next.js web app for our team: houses, tours, submissions, leads. |
| API | `apps/api` | Hono backend + background worker. One source of truth. |

Read these before doing anything:

| File | What it holds |
| --- | --- |
| `docs/PLAN.md` | Architecture, stack, data model, security, hosting, quality targets |
| `docs/ITERATIONS.md` | What to build, in order, with checklists, gates and "Done when" |
| `docs/DESIGN.md` | Look and feel, tokens, glass rules, every screen, motion |
| `docs/DECISIONS.md` | Every dependency and every decision that changed the plan, with the reason |
| `docs/REVIEW-LOG.md` | Findings from plan reviews; add yours when a review changes the plan |
| `docs/MEMORY.md` | Where we are, what was learned, what is next. Read first, update always |

Full plan online (owner-facing): https://claude.ai/artifact/VTdtyNdTyVLB2voqrwr4nN
Brand reference: the Uplink website design https://claude.ai/artifact/NhERouqTR2KngSBXJFPPbY

## How to work

- **One iteration at a time, in order.** Never start the next one until every "Done when" item of the
  current one is true and its gate (if any) has passed.
- **Gates need the owner's explicit OK in chat.** Stop at each gate, say what is ready and how to check
  it, and wait.
- **At the start of every session:**
  1. Read `docs/MEMORY.md`, then `docs/ITERATIONS.md`.
  2. Run `git status`, `git log --oneline -10` and `gh pr list`.
  3. Say in one or two lines which iteration and task is next.
- **Keep the project memory current.** `docs/MEMORY.md` is the repo's memory between sessions.
  - **Every task:** update it in the same pull request, before the final push: "Where we are", any
    gotcha learned, any small convention agreed.
  - **Every iteration:** after the iteration review, add its summary (what was built, review rounds,
    what is left) and set the next iteration and task.
  - Keep it short and true: rewrite stale lines, remove what is done. No secrets or personal data.
- **Plan before coding** anything bigger than a small fix.
- **Talk to the owner in short, plain sentences.** Little text, no jargon.
- **If the plan turns out to be wrong** (for example, a spike fails), stop. Explain it in two or three
  lines, propose the change, and update `docs/PLAN.md` and `docs/DECISIONS.md` only after he agrees.
- **Tick finished tasks** in `docs/ITERATIONS.md` in the same pull request that finishes them.
- **Ask the owner only when the decision is his:** app name, copy wording, prices and fees, phone
  numbers, client names, anything that costs money, and gates. Decide everything technical yourself,
  following the plan.

## Git rules

### Never mention tools or AI (hard rule)

Commit messages, commit trailers, pull request titles and bodies, branch names, tags, release notes,
issue text and code comments must **never** mention Claude, Anthropic, AI, LLM, "assistant",
"agent-generated" or any coding tool.

- No `Co-Authored-By:` trailers. No "Generated with …" lines. No 🤖 or similar emoji.
- `.claude/settings.json` turns off the default attribution. Do not change that.
- `scripts/check-commit-message.mjs` runs as the `commit-msg` hook and rejects these words.
- CI runs the same script on every commit in the pull request, and on the PR title and body.
- Write messages the way a careful human engineer on this team would.
- When a commit or PR changes this rules file or `.claude/`, call it "agent rules" or "repo rules" in
  the message (the checker rejects the file name).

### Branches, commits, pull requests

- **`main` is always deployable.** Changes reach it only through pull requests with green CI.
  Branch protection on from Iteration 0.
- **One branch per task:** `feat/i<N>-<short-name>`, `fix/i<N>-<short-name>`, `refactor/…`,
  `chore/…`, `docs/…`, `test/…`. Example: `feat/i1-home-screen`.
- **Commits:** small, Conventional Commits (`feat:`, `fix:`, `refactor:`, `perf:`, `test:`, `docs:`,
  `chore:`, `build:`, `ci:`), optional scope (`feat(mobile): …`, `fix(api): …`), imperative mood,
  subject under 72 characters, body explains *why* when it is not obvious.
- **Milestones and issues:** one GitHub milestone per iteration, one issue per checklist task, created
  at the start of the iteration with `gh`.
- **Pull request body:**
  - what changed and why
  - how it was tested (platforms, languages, screen sizes)
  - screenshots or a short screen recording for any UI change (ckb first)
  - review rounds: how many, and what each one fixed (see "Senior review loop")
  - `Closes #<issue>`
- **Merging:** squash merge, delete the branch.
- **End of each iteration:** tag `v0.<N>.0` and publish a GitHub release with three to five
  plain-language bullet points. Store launch is `v1.0.0`.
- **Never:** force-push `main`; commit secrets (`.env*`, keys, tokens, keystores, `google-services.json`
  with real values); commit owner or customer personal data; skip hooks with `--no-verify`.
- Use the `gh` CLI for issues, milestones, pull requests and releases.

### First-time setup (part of Iteration 0)

The GitHub repository already exists: `https://github.com/Mhamad-Raad/real-estate-uplink`.

0. If a `_setup/` folder exists: move `_setup/claude/` to `.claude/` and `_setup/github/` to
   `.github/` (keep the files inside as they are), then delete `_setup/`.
1. First commit: `CLAUDE.md`, `AGENTS.md`, `README.md`, `docs/`, `.claude/`, `.github/`, `scripts/`.
2. `git branch -M main`, `git remote add origin https://github.com/Mhamad-Raad/real-estate-uplink.git`,
   `git push -u origin main`.
3. From then on, all work goes through branches and pull requests.

## Code rules

### Architecture (clean, layered, inward dependencies)

- **API:** every feature is a module in `apps/api/src/modules/<name>/` with four layers:
  `domain/` → `application/` → `infrastructure/` and `interface/`. Domain imports nothing outside
  itself and `shared/kernel`. Application depends on ports (interfaces), never on Drizzle, Hono, R2 or
  any SDK. Infrastructure and interface implement and call the application layer. Wiring happens only
  in the composition root (`apps/api/src/main.ts`, `apps/api/src/worker.ts`).
- **Business rules live in the domain** (for example "price through us ≤ official price", allowed status
  changes). Routes, screens and components never decide business rules.
- **Permission checks live in use cases**, not only in route middleware.
- **Public and staff responses are different presenters.** Never return a database row or a domain
  entity directly. Private fields (owner name and phone, internal notes, exact location when hidden)
  exist only in staff presenters.
- **Apps (mobile, dashboard):** routes/pages are thin; real work is in `src/features/<feature>/`
  (components, hooks, view models). Shared UI is in `src/ui/`. Data access only through
  `packages/api-client`. No `fetch` calls scattered in components.
- **Shared contracts:** every request, response, enum and filter shape is a Zod schema in
  `packages/contracts`. Types are inferred from it. Never redeclare a shape by hand.
- **The lint setup enforces layer boundaries** (eslint-plugin-boundaries or dependency-cruiser). Do not
  disable it.

### TypeScript and style

- `strict` on, plus `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`. No `any`, no
  `as unknown as`, no `@ts-ignore`. `@ts-expect-error` only with a reason and an issue link.
- Exhaustive `switch` on every union (`assertNever`).
- Errors: domain errors are typed classes; use cases return results or throw domain errors that the
  interface layer maps to the one API error format. Never swallow an error. Never `catch {}`.
- Small, focused files and functions. Soft limit 300 lines per file, 50 per function; split before that.
- Clear names over comments. Comments explain *why*, never *what*.
- No dead code, no commented-out code, no `console.log` (use the logger), no `TODO` without an issue link.
- Money is an integer in the smallest unit plus a currency code. Never a float.
- Dates are stored in UTC and shown in `Asia/Baghdad`.
- Prettier formats; ESLint must be clean with zero warnings.

### Languages, right-to-left, digits

- Locales: `ckb` (Kurdish Sorani, default), `ar`, `en`. Never use `ku` as a locale code.
- **No hard-coded words.** Every visible string comes from `packages/i18n`. Placeholders look like
  `[PLACEHOLDER: what goes here]`; CI fails on them from Iteration 8.
- **Right-to-left first.** Build and check every screen in `ckb` first.
  - Mobile: use `start`/`end` (`marginStart`, `paddingEnd`, `start: 0`), never `left`/`right`. Flip
    directional icons in RTL.
  - Dashboard: logical CSS only (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`). A lint rule enforces it.
- **Digits:** show 0–9 in all languages. All number, money, area and date formatting goes through
  `packages/i18n` formatters (they add `-u-nu-latn`).
- Phone input converts Arabic-Indic (٠–٩) and Persian (۰–۹) digits, spaces and dashes, then
  normalizes to E.164 (`+9647XXXXXXXXX`). Phone fields are LTR.
- Wrap mixed-direction values (prices, codes like `UPL-0123`, phone numbers) so they never flip.
- Search text is normalized for Kurdish and Arabic letter variants (ي/ی, ك/ک, ه/ە, ة/ە and similar),
  using the one function in `packages/i18n`.

### Dependencies and versions

- Use the **latest stable** version of each tool when it is first added. Renovate keeps them current.
- **Read the official docs for the installed version before using an API.** For Expo, run
  `npx @expo/agent-cli docs:sync` and read the synced docs. For Next.js, read
  `node_modules/next/dist/docs/`. Do not rely on memory for APIs that change between versions.
- No new dependency without a reason. Every dependency added gets one line in `docs/DECISIONS.md`
  (what, why, alternatives considered). Prefer the platform and what is already installed.

### Tests

- Domain: unit tests for every rule. Use cases: tests with in-memory adapters.
- API: integration tests against a real Postgres (Testcontainers) for repositories and routes.
- **Private-field tests:** every public endpoint has a test proving owner and internal fields never
  appear in its response.
- Dashboard: Playwright for the main flows. Mobile: Maestro flows for the main journeys before each
  release. Components with logic get unit tests (Vitest / Jest per app).
- A bug fix starts with a failing test that reproduces it.

### Security (always)

- Validate every input with the shared Zod schemas at the edge. Never trust the client.
- Parameterized queries only (Drizzle). No string-built SQL.
- Secrets only in environment variables; `.env.example` lists names with no values.
- Uploads only through short-lived signed links limited by type, size and key prefix; every image is
  re-encoded by the worker.
- Rate limits on every public write. Audit log on every staff write.
- When unsure whether something is safe, treat it as unsafe and say so.

## Senior review loop (every task, before the pull request)

Act as a senior engineer reviewing someone else's code. Be strict. Do not leave bugs or loopholes.

1. Review the full diff against this checklist:
   - **Correct:** does it do what the task says, including edge cases (empty, one, many, very long text,
     slow network, offline, no permission, concurrent edits, old app version)?
   - **Secure:** input validation, permissions in the use case, no private field in public output, no
     secret in code or logs, rate limits, upload limits.
   - **Clean:** right layer, no business logic in UI or routes, no duplication, clear names, small units,
     no dead code, no leftovers (logs, TODOs, debug flags).
   - **Typed:** no `any`, contracts used, exhaustive switches.
   - **UI:** matches `docs/DESIGN.md`; ckb/ar/en checked; RTL correct; loading, empty, error and offline
     states present; touch targets ≥ 44 pt; contrast 4.5:1 (also on glass); Reduce Motion and Reduce
     Transparency respected; screen reader labels.
   - **Fast:** no needless re-renders, lists virtualized, images sized, no N+1 queries, indexes exist.
   - **Tested:** tests cover the change, including the failure paths. CI green.
   - **Docs:** `ITERATIONS.md` ticked; `DECISIONS.md` updated if a dependency or decision changed.
2. Fix everything found.
3. **Review again from scratch**, not only the fixes. Repeat until a full pass finds nothing.
   At most 3 rounds; if something is still open after that, report it plainly to the owner.
4. For security-related work, data model or migration changes, auth, uploads, and anything touching
   money or personal data: also run the **`senior-reviewer` agent** (`.claude/agents/senior-reviewer.md`),
   which reviews with fresh eyes. Fix what it finds and run it again until it is clean.
5. In the pull request, list the review rounds and what each fixed.

**Never commit or push work that has not passed this loop.** At the end of every iteration, also review
the whole iteration together and fix what you find before tagging it (steps in `docs/ITERATIONS.md`,
"How every task and every iteration ends").

## Quality gates (CI must enforce these)

| Gate | Limit |
| --- | --- |
| Lint, format, typecheck | zero errors, zero warnings |
| Unit + integration tests | all green |
| Layer boundaries | no violations |
| Commit messages, PR title/body | Conventional Commits; no tool or AI mentions |
| Secrets scan | none found (gitleaks) |
| Dependency audit | no high or critical |
| Dashboard LCP (lab, mobile) | under 2.5 s |
| API p95 (staging load test, Iteration 7) | under 200 ms |
| Mobile cold start, mid-range Android | under 2.5 s (checked each release) |

## Commands (create in Iteration 0, keep them working)

```
pnpm dev               # all apps in dev mode (turbo)
pnpm dev:mobile        # Expo dev server
pnpm dev:dashboard     # Next.js dev server
pnpm dev:api           # API + worker with local Docker services
pnpm db:up             # start local Postgres/PostGIS, MinIO, Mailpit
pnpm db:migrate        # run migrations
pnpm db:seed           # seed sample data
pnpm db:backup         # full backup of the local database (pgBackRest to MinIO)
pnpm db:restore-test   # restore the latest backup in a throwaway container and check it
pnpm lint              # ESLint + Prettier check, all packages
pnpm typecheck         # tsc --noEmit, all packages
pnpm test              # unit + integration tests
pnpm e2e               # Playwright (dashboard)
pnpm e2e:mobile        # Maestro flows (needs a running build)
pnpm build             # build everything
```

## Definition of done for every pull request

- CI green.
- Checked in `ckb`, `ar` and `en`. Mobile on an iPhone and an Android (simulator is fine except for
  glass, tour and performance work, which need real devices). Dashboard at 1440 px and 390 px.
- Review loop done and listed in the PR.
- Screenshots for UI changes.
- Related checklist item ticked in `docs/ITERATIONS.md`.
- `docs/MEMORY.md` updated.

## The owner

Mhamad Raad (GitHub `Mhamad-Raad`). Keep messages short and simple. He approves gates, copy, prices,
names, phone numbers and anything that costs money.
