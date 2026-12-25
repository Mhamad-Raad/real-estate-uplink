# Review log

Plan and architecture reviews. Newest first. Code reviews go in pull requests, not here.

## 2026-12-20 — Plan review (3 rounds)

### Round 1: 14 findings, all fixed in PLAN, ITERATIONS and DESIGN

| #   | Finding                                                                                 | Fix                                                                          |
| --- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 1   | Liquid Glass exists only on iOS 26+, and most phones in Iraq are Android                | Equal-quality blur fallback; Spike A on a mid-range Android in Iteration 0   |
| 2   | The 360° tour is the main feature and biggest risk, but was first tested in Iteration 4 | Spike B in Iteration 0                                                       |
| 3   | UI on mock data drifts from the real API                                                | `packages/contracts` first in Iteration 1; mocks built from the same schemas |
| 4   | Bundle ID / package name are permanent after the first store upload                     | Decided in Iteration 0                                                       |
| 5   | Old app versions stay installed for years                                               | `/v1` versioning; `minSupportedVersion` + update screen                      |
| 6   | Switching to RTL needs an app restart                                                   | Language picker on first launch; restart on change                           |
| 7   | Owner phone could leak through a public endpoint                                        | Separate presenters + private-field tests on every public endpoint           |
| 8   | Some owners don't want an exact address public                                          | `location_precision`; approximate point snapped to a ~300 m grid             |
| 9   | "Price through us" could exceed the official price                                      | Domain rule + price history                                                  |
| 10  | Hot score can be gamed                                                                  | One event per type/listing/install per hour                                  |
| 11  | Featured houses could stay featured forever                                             | `featured_until` + expiry job                                                |
| 12  | Kurdish/Arabic letter variants break search                                             | Normalized `search_text` + area aliases                                      |
| 13  | Two agents editing one house overwrite each other                                       | `version` column, `409 VERSION_CONFLICT`                                     |
| 14  | Publishing private homes without a written agreement                                    | Publish requires an owner agreement document                                 |

### Round 2: 4 findings in the fixes, all fixed

| #   | Finding                                                                                                   | Fix                                                                                         |
| --- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| 15  | 4 GB VPS can run out of memory tiling a 16K panorama next to Postgres and Next.js                         | 8 GB VPS, one tiling job at a time, `limitInputPixels`                                      |
| 16  | Nightly dumps can lose up to a day of leads                                                               | pgBackRest with continuous WAL; monthly restore drill                                       |
| 17  | USD and IQD listings can't share one price filter                                                         | `price_usd_cents` from a staff-set rate; stale-rate warning                                 |
| 18  | Anonymous photo uploads from "List your house" can be abused; deep links planned before the domain exists | Private bucket, count/size limits, staff-only signed reads; deep links moved to Iteration 9 |

### Round 3: no findings

Checked against the website's rules, the brand brief, the budget, and store requirements.
