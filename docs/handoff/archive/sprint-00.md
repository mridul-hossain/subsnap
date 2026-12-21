# Sprint 0 handoff (archived)

> Final handoff of Sprint 0 (scaffold and foundations), as committed in f6a96ae on 2026-12-20. Frozen: do not
> edit. Open owner-blocked items (S0-11 to S0-13) carried over to the live handoff.

## Handoff — current state

> Read this first in every session. Update it before you stop (and whenever the usage guard fires).

- **Status:** ACTIVE  <!-- ACTIVE | PAUSED (usage limit) | BLOCKED (needs owner) -->
- **Updated:** 2026-12-19 (session 1)
- **Sprint:** 0 — Setup (docs/sprints/sprint-00.md)
- **Branch in flight:** `docs/readme-license-security` (README, LICENSE, SECURITY, notices)
- **Repo:** https://github.com/mridul-hossain/subsnap (public; `main` protected: PR + `Typecheck, lint, test` required, merge commits only, no force-push or deletion) · CI: `CI` (every PR/main), `DB` (supabase/** only)

## Done
- Bootstrap on `main`: Expo SDK 58 scaffold, tooling, i18n, money helpers, app variants, EAS profiles, docs, ADRs,
  agent settings/subagents/skills, usage guard (c3783ed).
- CI fix merged: types shim, permission hardening, Actions v5. CI ~1 min/run.
- Repo made public with rewritten history (owner's no-reply identity, no AI attribution). The old private repo is
  `mridul-hossain/subsnap-archive-private` (still has the old history): the owner can delete it. Backup bundle in the
  session scratchpad only. Secret scanning + push protection + Dependabot alerts on.
- S0-10 merged (PR #1): schema, RLS, least-privilege grants, 58 pgTAP assertions, DB CI job.

## In progress
- Docs PR `docs/readme-license-security`: production README, contributing guide, security policy, license fix
  (the template's Expo MIT license was replacing ours), third-party notices.

## Next (in order)
1. Merge the docs PR. Then write the local learning guides (gitignored) and copy the blueprint PDF into docs/blueprint/.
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
- License: the repo is public but **all rights reserved** (the default when no license is granted). Say if you want an
  open-source license (e.g. MIT, Apache-2.0) instead.
- Delete the archived private repo `subsnap-archive-private` once you no longer need the old history.
- OK for the dev agent to merge its own PRs (merge commit, branch kept) once CI + reviewers are green (current practice), or require your approval?
