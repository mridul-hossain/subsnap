# Handoff — current state

> Read this first in every session. Update it before you stop (and whenever the usage guard fires).
> Completed sprints: `docs/handoff/archive/sprint-NN.md` (frozen). Each sprint runs in a new conversation.

- **Status:** PAUSED (usage limit; 5-hour window resets 2026-12-22 03:10)  <!-- ACTIVE | PAUSED (usage limit) | BLOCKED (needs owner) -->
- **Updated:** 2026-12-21 23:25 (session 5)
- **Sprint:** 1 — Auth and app shell (docs/sprints/sprint-01.md). Owner: sign-in is required; finish S1-6 and S1-7
  in Sprint 1 (no sprint close yet).
- **Branch in flight:** `feat/s1-7-apple-google-signin` (local only, NOT pushed; commits `741ea30`, `112dbf9`, plus
  this handoff). `main` on GitHub is at `5743e65` (PR #25), NOT yet rewritten; see "In progress" first.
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

- S1-6 part 3 (PR #24, merged): `public.delete_account()` RPC, `deleteAccount()`, the confirmation sheet
  (`confirm-sheet.tsx`, `pill-button.tsx`). Verified on the emulator. Review follow-ups: (1) run `delete_account()`
  on hosted staging once S0-13 exists; (2) `auth.audit_log_entries` keeps the email after deletion: purge or state it
  in the privacy policy (Law 25); (3) screen-reader focus isn't returned to Delete account after Cancel (minor).
- PR #25 (merged): Dependabot removed at the owner's request (`.github/dependabot.yml` deleted, alerts off in repo
  settings, docs updated). Audit triage before that: all remaining moderate/high alerts are in Jest or Expo build
  tooling, none ship in the app, no safe override exists; recheck at the next SDK bump.
- Learning guides 01–12 all written in `docs/learning/` (gitignored). Guide 10 teaches RevenueCat/Sentry/PostHog from
  the ADRs (not installed yet); guide 08's Maestro part is description only.

## In progress
1. **Main history rewrite (owner approved a one-time exception on 2026-12-21: "Rewrite main's history").** Goal:
   Dependabot off the GitHub contributors list. Its only commit on main is `078dd7e` (PR #2).
   - Done: rewritten clone at `C:/Users/mridu/AppData/Local/Temp/claude/s/246802025478/scratchpad/rewrite` (git
     filter-repo with a mailmap: Dependabot → owner noreply identity, its `Signed-off-by` line removed). Checked:
     60 commits, same tree as `5743e65`, zero Dependabot authors/committers. New main tip `8a6311a`. The scratchpad
     can be wiped by a reboot; if it is gone, redo it (mailmap line:
     `Md Mridul Hossain <59077783+mridul-hossain@users.noreply.github.com> <49699333+dependabot[bot]@users.noreply.github.com>`).
   - Remaining: from that clone, `git push --force-with-lease=main:5743e655cbd7f76f87aee3547c430315cca91e99 origin main`.
     Classic protection has `allow_force_pushes: false` (enforce_admins off); if GitHub rejects, briefly allow force
     pushes, push, restore. If Claude's permissions deny the push, ask the owner to run it with `!`.
     Rollback: `git push --force-with-lease=main:8a6311a origin 5743e655cbd7f76f87aee3547c430315cca91e99:main`.
   - After the push: `git fetch` and `git branch -f main origin/main` locally; rebase the unpushed S1-7 branch:
     `git rebase --onto origin/main a7d231f feat/s1-7-apple-google-signin`; check the contributors list
     (`gh api repos/mridul-hossain/subsnap/contributors`; GitHub can take a while to refresh). Note in the devlog
     that commit IDs quoted in older docs/PRs no longer match main.
2. **S1-7 Apple and Google sign-in** on `feat/s1-7-apple-google-signin` (written by an agent; 162 tests, db tests
   pass): `src/state/social-sign-in.ts`, account card buttons, ADR-015, `expo-apple-authentication`, `expo-crypto`,
   `@react-native-google-signin/google-signin` 17, `supabase/config.jsonc` providers via `env(...)`. Before the PR:
   - Fix the automatic security review findings: (a) account pre-hijacking via identity linking: turn on
     `auth.email.enable_confirmations` and block password sign-ups (the app only uses email codes and social);
     (b) clear the Google SDK session on sign-out and deletion (`GoogleSignin.signOut()` / `revokeAccess()`, ignore
     failures); (c) Google nonce check is skipped (`skip_nonce_check: true`, the free library can't pass a nonce):
     record it as an accepted risk in ADR-015 and make sure ID tokens are never logged.
   - Also open: Google button may not meet Google's branding rules (G logo, Roboto); Jest per-test timeout raised to
     20 s; Apple token revocation on deletion belongs in the `/delete-account` Edge Function (needs the Apple secret
     server-side).
   - Then run security-reviewer + a11y-i18n-reviewer, open the PR, merge when green. Testing on devices waits on the
     owner's Apple/Google accounts, client IDs and a dev-client rebuild (S0-11).
3. CLAUDE.md says the repo is a "private repo"; it is public (`gh repo view`). Fix that line in the next docs PR.

## Next (in order)
1. Finish In progress 1, then 2.
2. Sprint 2 (new conversation): seed `docs/catalog-services.md` and `supabase/seed/plans.csv` with EMPTY prices (never guess prices).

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
