# Architecture

Source: blueprint section 5. The Expo app keeps its data in on-device SQLite and syncs to Supabase. Reminders and
recommendations are computed on the phone; the server handles sign-in, sync, push fan-out and purchase webhooks.

```
Phone (Expo, iOS + Android)                         Supabase
  Screens: Expo Router, Zustand, TanStack Query  <-- sign-in -->  Auth (email code, Apple, Google)
  Local DB: expo-sqlite (source of truth)        <-- sync/catalog, HTTPS + JWT -->  Postgres + RLS
  Recommendation engine (offline)                                 Edge Functions: sync, export, delete, webhooks
  Local notifications                                             pg_cron: daily reminder fan-out --> Expo Push
  Android usage snapshot (opt-in, device only)
  Secure store (session token: Keychain/Keystore)
Outside: Sentry (crashes) · PostHog (opt-in analytics) · RevenueCat (purchases, webhook -> Supabase) · Expo Push
```

## Repository layout
| Path | Contents |
|---|---|
| `src/app/` | Expo Router routes (thin screens) |
| `src/domain/` | Pure, fully tested business logic (money, billing, recommendations) |
| `src/i18n/` | i18next setup and en-CA / en-US / fr-CA strings |
| `supabase/` | migrations, tests (pgTAP), functions, seed |
| `docs/` | PRD, specs, ADRs, privacy, engineering, sprints, devlog, handoff |
| `.claude/` | settings, hooks (usage guard, format), subagents (development group + specialist reviewers), skills |
| `scripts/agent/` | usage-guard pause/resume tooling |
| `.maestro/` | E2E flows (from sprint 4) |

Deviation from the blueprint's "/app" folder: SDK 58's default template puts routes in `src/app/`, so the Expo project
lives at the repo root with routes in `src/app/` (recorded in the devlog, 2026-12-19).

## Data model
The schema is defined by the migrations in `supabase/migrations/` (source of truth). Summary:
- `profiles` (locale, currency, timezone, analytics_opt_in, suggestions_opt_in — both default false)
- `services_catalog`, `service_plans` — public, read-only catalog
- `subscriptions` — device-generated UUIDs, integer cents + currency, cycle, renewal, trial, usage, needs, essential
- `usage_checkins`, `recommendations` (status rows only sync), `push_tokens`, `entitlements`, `app_config` (public flags)
- `audit_log` — deletion and export events (repudiation control)
- Device only, never synced: `usage_daily(package_name, day, foreground_ms)` in SQLite

Every user table: RLS with owner-only policies (`user_id = auth.uid()`) and a pgTAP test. Money is integer cents + ISO
currency, never floats.

## API, jobs and client state
- CRUD via PostgREST with types from `supabase gen types`.
- Edge Functions: `POST /sync`, `POST /revenuecat-webhook`, `POST /delete-account`, `GET /export`; v2 `POST /review-summary`.
- Account deletion in the app calls the `public.delete_account()` RPC (security definer, caller only): one
  transaction deletes the auth user (all user tables cascade) and writes the `audit_log` row. `POST /delete-account`
  wraps it later to revoke the Apple token (S1-7) and to serve the public web deletion page.
- Catalog read through PostgREST, cached in SQLite, refreshed at launch when older than 7 days.
- Recommendations computed on device; only their status rows sync.
- pg_cron: daily `reminder-fanout`; monthly stale-plan and cancel-link check.
- Client: Zustand (UI), TanStack Query (server cache), expo-sqlite (+ Drizzle optional); refresh token only in expo-secure-store.

## Environments
`development` (local Docker Supabase), `preview` (staging Supabase project), `production`. Bundle ID suffixes `.dev`,
`.preview` (app.config.ts, APP_VARIANT from eas.json). Feature flags and threshold overrides in public-read `app_config`.
