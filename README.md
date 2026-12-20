# SubSnap

[![CI](https://github.com/mridul-hossain/subsnap/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/mridul-hossain/subsnap/actions/workflows/ci.yml)
[![DB](https://github.com/mridul-hossain/subsnap/actions/workflows/db.yml/badge.svg?branch=main)](https://github.com/mridul-hossain/subsnap/actions/workflows/db.yml)
![Platforms](https://img.shields.io/badge/platforms-iOS%20%7C%20Android-informational)
![Status](https://img.shields.io/badge/status-pre--alpha-orange)

SubSnap is a mobile app that helps people in Canada and the United States keep track of their subscriptions, free trials
and recurring bills, and stop paying for the ones they no longer use. It is available in English and Canadian French.

> **Status:** pre-alpha (Sprint 0, project foundation). The app is not yet available in the app stores.

## Features (v1 scope)

- **Reminders** before every renewal and before a free trial converts to a paid plan.
- **Cancel guides** that take the user straight to each service's cancellation page, with step-by-step instructions.
- **Smart suggestions** (cancel, keep, downgrade, upgrade or switch to annual billing), each with a plain-language reason
  and the yearly saving. Suggestions are computed on the device and never recommend cancelling a subscription the user
  has marked as essential.
- **Fast entry** by manual input, a curated service catalog, or on-device text recognition (OCR) of a receipt or
  screenshot.
- **Private by design:** no bank linking and no email scanning in v1. Analytics are opt-in only.

See the [product requirements](docs/prd.md) for the full scope, personas and success metrics.

## Tech stack

| Area | Technology |
| --- | --- |
| App | [Expo SDK 58](https://docs.expo.dev/) (React Native 0.88), TypeScript (strict), Expo Router |
| State | Zustand (UI state), TanStack Query (server state) |
| Local data | expo-sqlite with Drizzle ORM (local-first: works offline and without an account) |
| Backend | [Supabase](https://supabase.com/docs): Postgres with row-level security, Auth, Edge Functions, pg_cron |
| Payments | RevenueCat |
| Observability | Sentry (crash reporting), PostHog (product analytics, opt-in only) |
| Localization | i18next: `en-CA`, `en-US`, `fr-CA` |
| Quality | Jest, React Native Testing Library, fast-check, pgTAP, Maestro, ESLint, Prettier, commitlint |
| Delivery | GitHub Actions (CI), EAS Build, EAS Submit, EAS Update |

The reasoning behind each choice is recorded in the [architecture decision records](docs/adr/).

## Getting started

### Prerequisites

- Node.js 22 LTS and npm
- Docker Desktop (only needed for the local Supabase backend)
- An [Expo](https://expo.dev/) account and a development build of the app on a device or emulator. SubSnap uses native
  modules, so Expo Go is not supported.

### Install and run

```bash
git clone https://github.com/mridul-hossain/subsnap.git
cd subsnap
npm ci
npx expo start --dev-client
```

To create a development build, run `npx eas-cli@latest build --profile development --platform android` (or `ios`).

### Local backend

```bash
npm run db:start   # start Postgres and Auth locally in Docker
npm run db:test    # run the pgTAP row-level security suite
npm run db:types   # regenerate src/types/db.ts from the local schema
```

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | TypeScript type check |
| `npm run lint` | ESLint (Expo configuration, Prettier-compatible) |
| `npm run format` / `npm run format:check` | Format the code base / verify formatting |
| `npm test` / `npm run test:ci` | Unit tests / unit tests with coverage thresholds (used in CI) |
| `npm run test:agent` | Tests for the repository automation scripts |
| `npm run db:start`, `db:test`, `db:lint`, `db:types` | Local Supabase: start, test, lint the schema, generate types |

## Project structure

```text
src/
  app/          Screens and navigation (Expo Router, file-based routes)
  components/   Shared UI components
  domain/       Pure business logic: money, schedules, recommendation rules (fully unit-tested)
  i18n/         Localization setup and translation files
  types/        Generated and shared types
supabase/
  migrations/   Versioned SQL migrations (row-level security on every table)
  tests/        pgTAP database tests
docs/           Product, architecture, decision records, engineering process, sprints and dev log
scripts/        Repository automation
.github/        CI workflows, Dependabot, pull request and issue templates
```

## Quality and delivery

- **Every change goes through a pull request.** `main` is protected: the CI check must pass, history stays linear,
  review conversations must be resolved, and force-pushes and deletion are blocked. Pull requests are merged with a
  merge commit, and branches are kept after merging so every change can be traced to its individual commits.
- **Continuous integration** runs on every pull request: type check, lint, formatting, unit tests with coverage
  thresholds, and a production dependency audit. Database changes also run every migration on a fresh Postgres
  instance, lint the schema and execute the row-level security test suite.
- **Supply chain:** workflow actions are pinned to commit SHAs and kept current by Dependabot. Secret scanning with push
  protection is enabled.
- **Commits** follow [Conventional Commits](https://www.conventionalcommits.org/), enforced by commitlint.
- **Releases** follow [Semantic Versioning](https://semver.org/). Notable changes are recorded in the
  [changelog](CHANGELOG.md).

The full development workflow is described in [CONTRIBUTING.md](CONTRIBUTING.md).

## Security and privacy

- Every database table has row-level security with owner-only access, least-privilege grants, and automated tests that
  prove one user cannot read or change another user's data.
- Money is stored as integer cents with an ISO 4217 currency code, and totals are never mixed across currencies.
- Secrets are never committed. On the device, tokens are kept only in the platform's secure storage.
- Android app-usage data used for suggestions stays on the device. It is never synced, logged or sent to analytics.

To report a vulnerability, follow the process in [SECURITY.md](SECURITY.md). The personal data the app handles is listed
in the [data inventory](docs/data-inventory.md).

## Documentation

| Document | Contents |
| --- | --- |
| [Product requirements](docs/prd.md) | Scope, personas, user stories, success metrics |
| [Recommendations engine](docs/recommendations.md) | Rules, reason codes, confidence levels and safety guarantees |
| [Architecture](docs/architecture.md) | System overview, data flow, environments |
| [Decision records](docs/adr/) | Architecture decisions and their trade-offs |
| [Data inventory](docs/data-inventory.md) | Personal data collected, where it is stored and for how long |
| [Sprint board](docs/sprints/) | Current sprint plan and ticket status |
| [Engineering log](docs/devlog/) | Day-to-day engineering log, newest first |
| [CI budget](docs/engineering/ci-budget.md) | How CI stays within the GitHub Free plan |

## License

Copyright © 2026 Md Mridul Hossain. All rights reserved. The source code is published for reference only; see
[LICENSE](LICENSE). Portions derived from the Expo project template remain under the MIT License; see
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
