# Handoff — current state

> Read this first in every session. Update it before you stop (and whenever the usage guard fires).
> Completed sprints: `docs/handoff/archive/sprint-NN.md` (frozen). Each sprint runs in a new conversation.

- **Status:** BLOCKED (needs owner: close Sprint 1 with S1-6/S1-7 carried over? see Open questions)  <!-- ACTIVE | PAUSED (usage limit) | BLOCKED (needs owner) -->
- **Updated:** 2026-12-21 (session 4, auto-resumed)
- **Sprint:** 1 — Auth and app shell (docs/sprints/sprint-01.md)
- **Branch in flight:** none. `main` is at PR #19 (plus this handoff update).
- **Repo:** https://github.com/mridul-hossain/subsnap (public; `main` protected: PR + `Typecheck, lint, test` required, merge commits only, no force-push or deletion) · CI: `CI` (every PR/main), `DB` (supabase/** only)

## Done
- Sprint 0 (except owner-blocked S0-11 to S0-13): scaffold, tooling, i18n, money helpers, variants, docs, 13 ADRs,
  CI, Supabase schema with RLS and 58 pgTAP assertions, README/CONTRIBUTING/SECURITY, merge-commit policy.
- Native Android dev setup (PR #7): `npm run android` builds the dev client; Windows notes in CONTRIBUTING (CMake
  3.31.6 long-path fix, x86_64-only builds, software rendering, memory).
- Usage guard works in the VS Code extension (PR #8): falls back to the account usage endpoint when no statusline
  snapshot exists. Owner approved reading the local login token; it is never printed or stored.
- ADR-014 Liquid Glass visual language and the Sprint 1 board (PR #9).
- S1-1 design tokens, WCAG contrast tests, `useReduceTransparency`, `GlassSurface` (PR #10).
- S1-2 four-tab shell (Home, Subscriptions, Savings, Settings), EN/FR, starter code removed (PR #11).
- S1-2b glass pass (PR #13): gradient backdrop via native `backgroundImage` (no new dependency), `GlassCard`,
  contrast tests on glass over every backdrop stop. Next visual steps: pill search field, icon chips, summary tiles
  and list groups as real data screens arrive (Sprint 2).

- S1-3 language picker (`feat/s1-3-language-picker`): choice saved with `expo-sqlite/kv-store` (sync read at
  start), radio rows on a GlassCard in Settings, `MinTouchTarget` now 44 pt iOS / 48 dp Android. Verified on the
  emulator: live switch (tab labels too) and the choice survives a restart. Dev client rebuilt for expo-sqlite.

- S1-4: one shared TanStack Query client (`src/state/query.ts`) provided in the root layout; queries treat
  "app in the foreground" as focus (PR #17, merged).
- S1-5 local-only mode skeleton: Zustand 5 store `useAccount` (`src/state/account.ts`, mode `local` by default;
  S1-6 sets `signedIn` from the Supabase session) and an Account card in Settings, EN/FR. Not persisted: the
  signed-in state will come from the stored session (PR #18, merged).
- S1-8 profile RLS tests for sign-in flows (`chore/s1-8-profile-rls-tests`): 64 pgTAP assertions (was 58):
  profile id cannot be moved, a token without a user id sees nothing, re-sign-in or provider linking keeps one
  profile and its settings, account deletion removes all user data (audit log kept by design).
- Agent workflow (owner request, 2026-12-20): auto-resume stays unattended in Windows Terminal, names the
  conversation `SubSnap · Sprint N · Auto-resume <date>` and opens the project in VS Code; existing conversations
  renamed by sprint. Sprint handoffs archived in `docs/handoff/archive/` (Sprint 0 archived).

## In progress
- Nothing in flight: S1-8 merged (PR #19). Sprint 1 is done except S1-6/S1-7 (blocked on the owner's accounts).
- Learning guides: only 01 (TypeScript) is written in `docs/learning/` (gitignored); 02–12 remain.

## Next (in order)
1. Owner decision: close Sprint 1 now (archive this file as `archive/sprint-01.md`, carry S1-6/S1-7 into
   Sprint 2, new conversation), or keep Sprint 1 open until the accounts exist.
2. Sprint 2 (new conversation): seed `docs/catalog-services.md` and `supabase/seed/plans.csv` with EMPTY prices (never guess prices).
3. Learning guides 02–12, one at a time (single thread).

## Local environment (this laptop)
- Emulator: `emulator -avd SubSnap_Lean -gpu swiftshader_indirect -no-boot-anim -no-audio` (host GPU rendering leaves
  the window black on Intel Iris Xe). Metro: `npx expo start --dev-client`. Owner notes: `docs/owner/` (gitignored).
- Stopped to free RAM: local Supabase (`npm run db:start` to restart) and the owner's automarket containers
  (`docker compose up` in that project).
- `android/local.properties` holds `cmake.dir` for CMake 3.31.6; re-add it after `npx expo prebuild --clean`.

## Blocked on the owner (cannot be done by the dev agent)
- S0-11 accounts: Apple Developer (US$99/yr), Google Play Console (US$25), Expo (free), Supabase (free → Pro at launch),
  RevenueCat, Sentry. Then: `npx eas-cli@latest login`, `eas init` (S0-12), staging Supabase project (S0-13).
  S1-6 (email sign-in) and S1-7 (Apple/Google sign-in) wait on these.
- Confirm GitHub billing spending limit is $0 (docs/engineering/ci-budget.md).
- Final bundle ID root (placeholder `com.subsnap.app` in app.config.ts).

## How auto-pause / auto-resume works
- Usage source: the statusline snapshot (terminal CLI) or, when it is missing or older than 60 s, the account usage
  endpoint (VS Code). Both write `.claude/state/usage.json`. PreToolUse hook `usage-guard.mjs` denies feature work at
  ≥80% of the 5-hour or weekly limit → update this file (Status: PAUSED), devlog entry, commit WIP on the feature
  branch, `node scripts/agent/pause.mjs` → Windows task `SubSnap-Resume` runs `scripts/agent/resume.ps1` 3 min after
  the reset and opens the coding agent in Windows Terminal with a resume prompt (unattended), titled
  `SubSnap · Sprint N · Auto-resume <date>`, and opens the project in VS Code. Every conversation is stored locally
  (`~/.claude/projects/D--Projects-subsnap/`); open it in VS Code from Past Conversations or the
  `vscode://anthropic.claude-code/open?session=…` link in `.claude/state/resume.log`, after the run has finished
  or paused (never two processes on one session).
- Threshold override: env `SUBSNAP_USAGE_THRESHOLD` (default 80). Cancel a scheduled resume:
  `Unregister-ScheduledTask -TaskName SubSnap-Resume`.

## Open questions for the owner
- Sprint 1 has only S1-6/S1-7 left, both waiting on your accounts. Close it now and carry them into Sprint 2
  (recommended, so work can move on to the catalog and offline tracking), or wait?
- License: the repo is public but **all rights reserved** (the default when no license is granted). Say if you want an
  open-source license (e.g. MIT, Apache-2.0) instead.
- Delete the archived private repo `subsnap-archive-private` once you no longer need the old history.
- OK for the dev agent to merge its own PRs (merge commit, branch kept) once CI + reviews are green (current practice), or require your approval?
- iPhone: run the app on your iPhone with Expo Go, or wait for the Apple Developer account and an EAS development build?
