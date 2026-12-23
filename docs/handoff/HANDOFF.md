# Handoff — current state

> Read this first in every session. Update it before you stop (and whenever the usage guard fires).
> Completed sprints: `docs/handoff/archive/sprint-NN.md` (frozen). Each sprint runs in a new conversation.

- **Status:** PAUSED (usage limit: weekly 80%, resets 2026-12-26 22:00)  <!-- ACTIVE | PAUSED (usage limit) | BLOCKED (needs owner) -->
- **Updated:** 2026-12-22 (paused during the Google sign-in emulator test)
- **Sprint:** 1 — Auth and app shell (docs/sprints/sprint-01.md). Owner: sign-in is required; finish S1-6 and S1-7
  in Sprint 1 (no sprint close yet).
- **Branch in flight:** `docs/pause-2026-12-22` (this handoff). `main` is at PR #31 (development group). Main's history was rewritten once on 2026-12-22 (see Done).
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
- Main history rewrite (owner-approved one-time exception), DONE 2026-12-22; do not run it again. Dependabot's commit
  now carries the owner's noreply identity. `main` went from `5743e65` to `8a6311a` (60 commits, same files); force
  pushes were allowed only for that push and are blocked again; CI and DB passed. Commit IDs quoted in older docs and
  PRs no longer match `main`.
  - Never merge a branch based on the old history: rebase it first. 23 older remote branches still have old commits.
  - Local `main` reset to `origin/main` (done). Local `backup/s1-7-pre-rebase` holds S1-7 before the rebase: never
    push it, delete it once S1-7 is merged. Contributors list now shows only the owner.

- S1-7 Apple and Google sign-in (PR #26, merged 2026-12-22): `src/state/social-sign-in.ts`, account card buttons,
  ADR-015. Account pre-hijacking closed: migration `no_password_signups` clears every password on `auth.users`, and
  `auth.email.enable_confirmations` is true (a password sign-up gets no session; checked against local auth). Google
  SDK signed out once the token is read; the skipped Google nonce check is an accepted risk (ADR-015). A11y: errors
  announced on iOS, cancel keeps the typed email, `supportedLocales` en/fr. CLAUDE.md now says the repo is public.

- S0-13 staging Supabase (2026-12-22): org "SubSnap" and project `subsnap-staging` (ref `dviabtnikdpdhddmmzeg`, Canada
  Central, Free plan), created by CLI with the owner's consent; the owner set the DB password (never seen by the
  agent). Repo linked. All 3 migrations applied (`db push --remote`; the CLI defaults to the local stack, which is why
  the owner's first push changed nothing). pgTAP suite passes on staging (tests now run as `postgres`: the CLI login
  role has no USAGE on `extensions`). Hosted auth: "Confirm email" on (`mailer_autoconfirm=false`), so a password
  sign-up gets no session. Triggers on `auth.users` are allowed on hosted.
- S0-12 step 1 (PR #28): `eas init` created @mridulhossain/subsnap; `owner` and `extra.eas.projectId` in
  `app.config.ts`.
- S0-12 step 2 (2026-12-22, owner go-ahead): first EAS cloud build, Android development profile, build
  `1ab0264f-052d-4bfb-baac-9a8689f9f89b`, FINISHED. EAS generated and holds the Android keystore (SHA-1
  `66:29:F0:31:B1:0B:3C:1C:DA:CA:94:FD:BA:18:AE:6C:84:9A:0E:89`, read from the APK with `apksigner`).
- S0-11 Google part (2026-12-22, owner's Google account, owner approved the emails and the User Data Policy): Google
  Cloud project `subsnap-518522`, Google Auth Platform External in Testing mode (owner's Gmail is the only test user),
  three OAuth clients: Web, iOS `com.subsnap.app.dev`, Android `com.subsnap.app.dev` + the SHA-1 above. IDs in
  `eas.json` (development), CONTRIBUTING and ADR-015. The Web client secret was shown once and stored nowhere.
  Staging Supabase: Google provider on, client IDs web+iOS, skip nonce check on, no secret.
- Agent policy (owner, 2026-12-22): work is split into agents by default until 2027-01-03, per the blueprint.
  Development group (CLAUDE.md "Development group", `.claude/agents/`): frontend-developer, backend-developer,
  tester, reviewer, observer, plus the specialist reviewers. They load in sessions started after it is merged.
- **No Apple Developer account (owner, 2026-12-22: "Avoid apple developer account as I don't want to spend
  money").** Android-first. iOS builds, TestFlight, Sign in with Apple setup and App Store release are deferred, not
  blocked; the iOS code paths stay (they cost nothing). Don't plan work that needs the account.

## In progress
- S0-11 accounts: Expo, Supabase and Google Cloud exist. Apple Developer: not buying (deferred). Still open (owner
  decides, ask first): Google Play (US$25 once, only needed for store release), RevenueCat, Sentry (free tiers).
- First Google sign-in test (IN PROGRESS when paused 2026-12-22): emulator cold-booted (`-no-snapshot-load -memory
  2048 -cores 2`; a normal boot hung "offline" with 1.5 GB RAM free). Local dev build replaced by the EAS APK
  (signature must match the Android OAuth client). Metro was started pointed at STAGING with env passed on the
  command line (no `.env` touched). "Continue with Google" shows (IDs wired); tapping it opened Google's add-account
  screen, because the emulator has no Google account. Waiting on the owner to sign in their Gmail there. Result not
  known yet. To resume: check `adb shell dumpsys account` for an account, screenshot the Account card, then check
  staging `auth.users` for the new user (read-only query). Faster alternative: the owner installs the APK on their
  own Android phone.
- S0-12: Android done; iPhone deferred (no Apple account). Preview/production builds need their own Google clients
  and the final bundle ID root.

## Open before release (from the S1-6/S1-7 reviews)
- Google button branding (official G logo, Roboto, Google's fills) before Google is enabled.
- Apple button text vs our label when the in-app language differs from the device language: check with VoiceOver on
  a device after the dev-client rebuild (`supportedLocales` needs the rebuild too).
- Apple token revocation on deletion, in the `/delete-account` Edge Function (needs the Apple secret server-side).
- Staging app wiring: point a dev build at staging (`EXPO_PUBLIC_SUPABASE_URL=https://dviabtnikdpdhddmmzeg.supabase.co`
  plus its publishable key) and try a real email-code sign-in. The built-in Supabase mailer only sends to org
  members and is rate limited: set up custom SMTP before inviting testers.
- When `expo-updates` is added: `eas update` does not read the build `env` in `eas.json`, so move the Google IDs to
  EAS environment variables (or set them for updates), or OTA updates will hide Google sign-in.
- Before the Google consent screen leaves Testing mode, revisit the skipped Google nonce check (ADR-015): it then
  applies to every user.
- `auth.audit_log_entries` keeps the email after deletion: purge on a schedule or state it in the privacy policy.
- Minor: success announcement after Apple/Google sign-in; focus return after Cancel on the delete sheet; Jest
  per-test timeout is 20 s.
- Local branch `backup/s1-7-pre-rebase` (never pushed) is no longer needed; the owner can delete it.

## Next (in order)
1. Try Google sign-in on Android with the dev APK (see In progress). Then the owner decides whether to close Sprint 1
   (iOS work is deferred, so it no longer blocks the close).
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
- S0-11 accounts not yet decided: Google Play Console (US$25 once), RevenueCat, Sentry. (Expo, Supabase and Google
  Cloud are done; Apple Developer is not being bought.)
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
