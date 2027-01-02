# Sprint 2: Core tracking and catalog (weeks 5–6)

Goal: add, edit and list subscriptions offline. Exit: 10 subscriptions added offline sync to a second device.

Started 2026-12-24. Android only (iOS deferred: no Apple Developer account). Source: blueprint section 18 (key
tickets), the data model, US-01, and prompts P2 and P3 in section 19.

| # | Ticket | Owner | Status |
|---|---|---|---|
| S2-1 | Billing logic, tests first (prompt P2): `src/domain/billing.ts` with `nextRenewal`, `monthlyEquivalent`, `wasteTotal`, `reminderDates`. Cover Jan 31 monthly renewals, leap years, DST in America/Toronto and America/Los_Angeles, CAD and USD in separate totals. The owner approves the tests before the code is written | Backend | Done 2026-12-25: PR #48 (renewal + monthly), #49 (waste + reminders; tester-found overflow fixed), #50 (fast-check properties). Follow-ups in HANDOFF |
| S2-2 | Server schema: `services_catalog` and `service_plans` (public, read-only, writable only by the service role) and `subscriptions` (owner-only RLS, least-privilege GRANTs, soft delete via `deleted_at`), pgTAP tests, regenerated `src/types/db.ts` | Backend | Done (PR #45): the tables already existed (Sprint 0 init migration); added pgTAP coverage (137 DB tests) and `billing_anchor`. Follow-up: tie `plan_id` to `service_id`, `trial_ends` check |
| S2-3 | Local SQLite schema on the device: subscriptions (ids generated on the device with `expo-crypto`), catalog cache, sync queue. Works in local-only mode without an account | Backend | Done 2026-12-26: PRs #57–#61 (five stacked PRs, each under 400 lines). Found on the way: Android backup and device transfer turned off (PR #54) |
| S2-4 | Catalog seed: top 150 services for CA and US with EN and FR cancel links (`docs/catalog-services.md`, `supabase/seed.sql`); plan seeding starts for the top 40 with EMPTY prices. Prices and cancel links come only from the providers' pages: the owner fills them (about 1 h a day, the long pole) | Owner + Backend | In progress 2026-12-29: code merged (PRs #71, #73, #74, #75): 165 services in 31 fixed categories, empty plan template for the top 40, 172 pgTAP tests. Waiting on the owner for prices and links; not on staging yet |
| S2-5 | Catalog cache: read `services_catalog` and `service_plans` through PostgREST, cache in SQLite, refresh at launch when older than 7 days | Backend | Done 2026-12-29: code merged (PRs #63–#66): migration 2 checks, `isCatalogStale`, `refreshCatalogAtLaunch`. Wired at launch in #80. #68: an empty plans list is accepted while no plan is cached (owner: "fail only if plans would vanish"), so service names cache once S2-4 seeds them |
| S2-6 | Add and edit form (prompt P3, US-01): catalog autocomplete after 2 letters, plan picker, price, cycle, CAD/USD, renewal date, free trial and trial end; rejects a negative price or a missing renewal date; saves offline | Frontend + Backend | In progress 2027-01-01: form logic (#79, #81, #82), form foundation (#80, #83, #84) and add screen (#87 to #96) merged; edit screen built, tested and reviewed, last fixes and emulator check left |
| S2-7 | Subscriptions tab: list with per-currency monthly totals, empty state, open to edit, delete (soft) | Frontend | Not started |
| S2-8 | Sync: Edge Function `POST /sync` (batch upsert since a cursor) and the client queue that pushes and pulls when signed in and online | Backend | Not started |
| S2-9 | Exit demo: add 10 subscriptions in airplane mode on one emulator, reconnect, see them on a second device signed in to the same staging account | Tester | Not started |

Order: S2-1 and S2-2 first (independent), then S2-3 and S2-5, then S2-6 and S2-7, then S2-8 and S2-9. S2-4 runs
alongside the whole sprint.

Dependencies: `drizzle-orm` (+ `drizzle-kit` dev), `react-hook-form`, `zod` and `@hookform/resolvers` added in PR #43
(owner OK 2026-12-24). Import the resolver only as `@hookform/resolvers/zod`, never the package root.

Owner decisions (2026-12-24):
- Billing anchor: new `subscriptions.billing_anchor date` keeps the original billing day (stops Jan 31 drifting to
  the 28th); `next_renewal` stays the computed next date that the server reminder job reads.
- Waste number: Android "no measured use in 60 days" counts only when the user's usage answer is unknown; Rarely and
  Never always count. Free trials are excluded. Custom cycles use a 365-day year.

Definition of Done for UI tickets: EN and FR strings, accessibility labels and roles, 44 pt targets, light and dark
mode, Reduce Transparency checked, and an accessibility and localization review with no blockers. Domain and data
tickets: tests first, then typecheck, lint and Jest (plus pgTAP for SQL) green.
