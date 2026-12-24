# Sprint 0 — Setup (weeks 1–2, started 2026-12-19)

Goal: everything runs end to end. Exit: dev build on Android with live reload (iPhone deferred: no Apple Developer account, owner 2026-12-22); CI green; ADRs merged.

| # | Ticket | Owner | Status |
|---|---|---|---|
| S0-1 | Scaffold Expo SDK 58, Expo Router, TypeScript strict (+ noUncheckedIndexedAccess) | Dev | Done |
| S0-2 | ESLint + Prettier, husky + commitlint (Conventional Commits) | Dev | Done |
| S0-3 | Jest (jest-expo) + RNTL + fast-check; coverage gate on src/domain | Dev | Done |
| S0-4 | i18n (en-CA, en-US, fr-CA) with key-parity test | Dev | Done |
| S0-5 | app.config.ts variants (.dev/.preview) + eas.json profiles | Dev | Done |
| S0-6 | CLAUDE.md, .claude settings, subagents, skills, format hook | Dev | Done |
| S0-7 | Usage guard (80% stop, handoff, auto-resume) | Dev | Done |
| S0-8 | Docs: PRD, recommendations spec, architecture, 13 ADRs, data inventory | Dev | Done |
| S0-9 | GitHub repo (public), CI (typecheck, lint, format, jest, agent tests, audit), PR/issue templates | Dev | Done |
| S0-10 | Supabase init, schema migration with RLS, pgTAP tests, CI DB job | Dev | Done |
| S0-11 | Accounts: Apple Developer, Google Play, Expo, Supabase, RevenueCat, Sentry | **Owner** | In progress: Expo, Supabase, Google Cloud done 2026-12-22; Apple Developer not bought (owner, cost: iOS deferred); Google Play, RevenueCat, Sentry created at publishing (owner, 2026-12-24; docs/engineering/publishing-accounts.md) |
| S0-12 | `eas init`, first development build on iPhone + Android | Owner + Dev | Android done 2026-12-22 (PR #28, first EAS dev build); iPhone deferred (no Apple Developer account) |
| S0-13 | Staging Supabase project + link (asks first) | Owner + Dev | Done: `subsnap-staging` (Canada Central), migrations applied, pgTAP suite passes on staging |
