# Handoff — current state

> Read this first in every session. Update it before you stop (and whenever the usage guard fires).

- **Status:** ACTIVE  <!-- ACTIVE | PAUSED (usage limit) | BLOCKED (needs owner) -->
- **Updated:** 2026-12-19 (session 1)
- **Sprint:** 0 — Setup (docs/sprints/sprint-00.md)
- **Branch in flight:** `feat/supabase-schema` (S0-10) — PR not opened yet
- **Repo:** https://github.com/mridul-hossain/subsnap (private) · CI: `CI` (every PR/main), `DB` (supabase/** only)

## Done
- Bootstrap on `main`: Expo SDK 58 scaffold, tooling, i18n, money helpers, app variants, EAS profiles, docs, ADRs,
  agent settings/subagents/skills, usage guard (c3783ed).
- PR #1 merged: CI typecheck fix (types shim), permission hardening, Actions v5. CI green (~1 min/run).

## In progress — S0-10 Supabase schema (`feat/supabase-schema`)
- Migration `20261220035414_init_schema.sql` (all blueprint tables + app_config + audit_log, RLS everywhere),
  pgTAP 28/28 green locally, `db lint` clean, `src/types/db.ts` generated, `DB` workflow added.
- Remaining: push branch, open PR, wait for CI + DB green, run security-reviewer, squash-merge.

## Next (in order)
1. Finish S0-10 (above).
2. Sprint 1 prep that needs no accounts: design tokens + tab shell (Home, Subscriptions, Savings, Settings) with i18n
   and a11y; language picker; local-only mode skeleton; Zustand + TanStack Query wiring. Branch per ticket.
3. Seed `docs/catalog-services.md` (top 40 services list) and `supabase/seed/plans.csv` with EMPTY prices (prompt R1) —
   never guess prices.

## Blocked on the owner (cannot be done by the dev agent)
- S0-11 accounts: Apple Developer (US$99/yr), Google Play Console (US$25), Expo (free), Supabase (free → Pro at launch),
  RevenueCat, Sentry. Then: `npx eas-cli@latest login`, `eas init` (S0-12), staging Supabase project (S0-13).
- Confirm GitHub billing spending limit is $0 (docs/engineering/ci-budget.md).
- Final bundle ID root (placeholder `com.subsnap.app` in app.config.ts).

## How auto-pause / auto-resume works
- Statusline writes `.claude/state/usage.json` (5-hour + weekly %). PreToolUse hook `usage-guard.mjs` denies feature work
  at ≥80% → update this file (Status: PAUSED), devlog entry, commit WIP on the feature branch,
  `node scripts/agent/pause.mjs` → Windows task `SubSnap-Resume` runs `scripts/agent/resume.ps1` 3 min after the reset
  and opens the coding agent in Windows Terminal with a resume prompt. Log: `.claude/state/resume.log`.
- Threshold override: env `SUBSNAP_USAGE_THRESHOLD` (default 80). Cancel a scheduled resume:
  `Unregister-ScheduledTask -TaskName SubSnap-Resume`.

## Open questions for the owner
- Keep the repo private (2,000 Actions min/month) or make it public (unlimited minutes, code visible)?
- OK for the dev agent to squash-merge its own PRs once CI + reviewers are green (current practice), or require your approval?
