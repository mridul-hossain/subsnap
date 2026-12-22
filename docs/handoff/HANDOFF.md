# Handoff — current state

> Read this first in every session. Update it before you stop (and whenever the usage guard fires).
> Completed sprints: `docs/handoff/archive/sprint-NN.md` (frozen). Each sprint runs in a new conversation.

- **Status:** ACTIVE  <!-- ACTIVE | PAUSED (usage limit) | BLOCKED (needs owner) -->
- **Updated:** 2026-12-21 (session 5, auto-resumed)
- **Sprint:** 1 — Auth and app shell (docs/sprints/sprint-01.md). Owner: sign-in is required; finish S1-6 and S1-7
  in Sprint 1 (no sprint close yet).
- **Branch in flight:** `feat/s1-6-sign-in-ui` (S1-6 part 2, no commits yet). `main` is at PR #21.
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

- S1-6 part 1 (PR #21, merged): `src/state/secure-storage.ts` (session only in Keychain/Keystore, 500-code-point
  chunks), `src/state/supabase.ts` (client `null` without `EXPO_PUBLIC_SUPABASE_URL` /
  `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; `startAuthSync` in the root layout), `useAccount` carries `email`,
  code-only bilingual email (10-minute code), CONTRIBUTING "Sign-in against local Supabase".
- PR #22 (merged): npm `overrides` pins `simple-plist`'s `plist` to ^5.0.1 for GHSA-rwwr-mcmf-whxp (high, published
  2026-12-21), which failed CI's audit step. Build-time Expo iOS tooling only. Drop it once `xcode`/`simple-plist`
  ship a fixed `plist`.

- S1-6 part 2 (PR #23, merged): `src/state/sign-in.ts` and the Settings Account card (email → code → signed in as
  <email> → Sign out), EN/FR, verified on the emulator. supabase-js needs no URL polyfill on RN 0.88.

## In progress
- S1-6 part 3 on `feat/s1-6-account-deletion`: `public.delete_account()` RPC (security definer, caller only; deletes
  the auth user, then writes the audit row only if a row was deleted; pgTAP 11 tests), `deleteAccount()` in
  `sign-in.ts`, and a confirmation sheet (`confirm-sheet.tsx`, shared `pill-button.tsx`, tokens `dangerSoft` and
  `scrim`) replacing the stock alert at the owner's request. Security and a11y/i18n reviews (run as parallel
  agents): no blockers; fixes applied (audit only on a real delete, success even if local sign-out fails, screen
  reader announcement, VoiceOver escape). Verified on the emulator: Cancel keeps the account, Delete removes the
  user, profile and data with one audit row. Remaining: open the PR, merge when CI is green.
- Open follow-ups from the reviews: (1) run `delete_account()` on hosted staging once S0-13 exists (local proves
  the grants, hosted roles are unverified); (2) Supabase's own `auth.audit_log_entries` keeps the email after
  deletion: purge on a schedule or state it in the privacy policy (Law 25); (3) after Cancel, screen-reader focus
  is not returned to the Delete account button (minor).
- Learning guides: only 01 (TypeScript) is written in `docs/learning/` (gitignored); 02–12 remain.

## Next (in order)
1. Merge S1-6 part 3 (see In progress).
2. S1-7: Apple (`expo-apple-authentication`) and Google sign-in via `signInWithIdToken`; code can be written now,
   testing waits on the Apple/Google accounts (S0-11). Apple token revocation on deletion goes in the
   `/delete-account` Edge Function, wrapping `delete_account()`.
3. Sprint 2 (new conversation): seed `docs/catalog-services.md` and `supabase/seed/plans.csv` with EMPTY prices (never guess prices).
4. Learning guides 02–12 (owner allowed multi-agent work again on 2026-12-21).

## Local environment (this laptop)
- Emulator: `emulator -avd SubSnap_Lean -gpu swiftshader_indirect -no-boot-anim -no-audio` (host GPU rendering leaves
  the window black on Intel Iris Xe). Metro: `npx expo start --dev-client`. Owner notes: `docs/owner/` (gitignored).
- Stopped to free RAM: local Supabase (`npm run db:start` to restart) and the owner's automarket containers
  (`docker compose up` in that project).
- `android/local.properties` holds `cmake.dir` for CMake 3.31.6; re-add it after `npx expo prebuild --clean`.
- Dev client rebuilt 2026-12-21 with `expo-secure-store`. Local Supabase is running; the emulator test account is
  `tester@example.test`. To start Metro with the Supabase variables, read `PUBLISHABLE_KEY` from
  `npx supabase status -o env` into `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (never print it) and set
  `EXPO_PUBLIC_SUPABASE_URL=http://10.0.2.2:54321`. The emulator drops fast `adb input text` keystrokes: type in
  short chunks. Reopen the app with `adb reverse tcp:8081 tcp:8081` and the `exp+subsnap://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8081` link.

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
- License: the repo is public but **all rights reserved** (the default when no license is granted). Say if you want an
  open-source license (e.g. MIT, Apache-2.0) instead.
- Delete the archived private repo `subsnap-archive-private` once you no longer need the old history.
- OK for the dev agent to merge its own PRs (merge commit, branch kept) once CI + reviews are green (current practice), or require your approval?
- iPhone: run the app on your iPhone with Expo Go, or wait for the Apple Developer account and an EAS development build?
