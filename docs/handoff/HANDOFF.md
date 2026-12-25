# Handoff — current state

> Read this first in every session. Update it before you stop (and whenever the usage guard fires).
> Completed sprints: `docs/handoff/archive/sprint-NN.md` (frozen). Each sprint runs in a new conversation.

- **Status:** ACTIVE (stopped by the owner 2026-12-25 mid-S2-3 test round; no agent running; resume at "Next" 1)  <!-- ACTIVE | PAUSED (usage limit) | BLOCKED (needs owner) -->
- **Updated:** 2026-12-25 (S2-1 done: PRs #48–#50; S2-2 done: #45; v0.1.0 released; backup off: #54; S2-3 in test)
- **Sprint:** 2 — Core tracking and catalog (weeks 5–6). Goal: add, edit and list subscriptions offline. Exit: 10
  subscriptions added offline sync to a second device. Board: `docs/sprints/sprint-02.md` (S2-1 to S2-9).
- **Branches in flight:** none. Keep, never merge: `feat/s2-1-billing` (tests-only round the owner approved),
  `test/s2-1-billing-properties` (superseded by `chore/s2-1-billing-properties`, PR #50), local
  `test/s2-1-billing-properties-draft` and `tester/*` branches, `feat/s1-7-signin-polish` (0b512b6).
  Main's history was rewritten once on 2026-12-22: never merge a branch based on the old history.
- **Repo:** https://github.com/mridul-hossain/subsnap (public; `main` protected: PR + `Typecheck, lint, test` required, merge commits only, no force-push or deletion; ruleset "Release tags are permanent": `v*` tags can be created but never moved or deleted, no bypass) · CI: `CI` (every PR/main), `DB` (supabase/** only)
- **Emulator safety:** on this emulator `adb shell input tap` bypasses TalkBack and presses controls directly: never tap
  blindly near the delete sheet (the emulator is signed in to the owner's real staging account). `scratchpad\tester\ctap.py`
  has NO Delete guard; use the tester's wrapper `scratchpad\tester\stap.sh`, which refuses taps near
  "Delete"/"Supprimer". `uiautomator events/dump` switch TalkBack off while capturing. TalkBack's notification
  permission was denied by a stray tap (undo:
  `adb shell pm clear-permission-flags com.google.android.marvin.talkback android.permission.POST_NOTIFICATIONS user-set user-fixed`).

## Standing decisions (owner)
- **No Apple Developer account** (2026-12-22, cost): Android-first. iOS builds, TestFlight, Sign in with Apple setup
  and App Store release are deferred; the iOS code paths stay. Don't plan work that needs the account.
- **Accounts at publishing** (2026-12-24): Google Play, RevenueCat, Sentry, PostHog, an SMTP service and the
  production Supabase project are created only when publishing. List, costs and prerequisites:
  `docs/engineering/publishing-accounts.md`. Don't ask about them before the sprint that needs them.
- **Agents until 2027-01-03:** work is split per CLAUDE.md "Development group" (`.claude/agents/`).
- **Only the owner as author** (2026-12-23): CI step "Commit authors (owner only)" (PR #33). Remaining Dependabot
  traces and the owner's steps: `docs/engineering/dependabot-contributor-cleanup.md`.
- Usage guard limit is 95% (owner, `.claude/settings.local.json`).
- **Releases** (2026-12-25, owner asked for industry practice): every sprint close is a SemVer minor release:
  `chore/release-vX.Y.Z` PR, annotated tag, GitHub Release (pre-release until 1.0.0 = first public store release).
  See CONTRIBUTING.md step 7. v0.1.0 = Sprint 1 close (5408bc8, Sprints 0+1); Sprint 2 closes as v0.2.0.

## Done
- Sprint 0 and Sprint 1 closed: see `docs/handoff/archive/sprint-00.md` and `sprint-01.md`. Sign-in (email code,
  Google on Android against staging), language picker, four-tab glass shell, account deletion, staging Supabase
  `subsnap-staging` (ref `dviabtnikdpdhddmmzeg`, Canada Central), EAS project and Android dev build.

## Next (in order)
1. S2-3 (local SQLite) in two stacked branches: `feat/s2-3-local-db` (123d110, schema + migrations + node:sqlite
   test double, 350 lines) and `feat/s2-3-local-db-access` (cc06b23, drizzle types + data access, 374 lines). The
   tester was stopped by the owner mid-round (2026-12-25), before reporting. Its work is local only, not pushed and
   not yet run to green:
   - `tester/s2-3-p1` a34b3f9: CHECK edge tests for migration 1 (+112 lines);
   - `tester/s2-3-p2` fd4523a: WIP access tests (+137 lines), committed by the main session when it stopped;
   - `tester/s2-3-bug` 6287b87: a failing test. The `reminder_days` CHECK accepts JSON5 (SQLite's JSON
     functions take it, for example trailing commas), which the app's `JSON.parse` can't read. Fix it in migration
     1, for example by requiring `json(reminder_days) = reminder_days` or comparing with the `->`/`json()` canonical
     form.

   On resume: the tester reruns from those local branches (worktree `.claude/worktrees/agent-ac60f7f7e2bf3ea56`),
   finishes the CHECK table and the device-risk notes (node:sqlite has SQLite 3.47; expo-sqlite 58 bundles
   3.53), and reports. Then the developer fixes the JSON5 bug and applies the owner's answers (2026-12-25): any
   renewal-date edit sets
   `billing_anchor` to the new date; add a nullable owner account id column to local subscriptions in migration 1
   (S2-8 asks "Add these N subscriptions to this account?" when another account signs in); the list keeps all
   non-deleted rows (S2-7 groups by status). Then tester again, reviews, PRs. Then S2-5 (catalog cache, stored in
   the S2-3 tables). Root layout should call `getLocalDb()` at start (frontend, with S2-6/S2-7).
   Android backup and transfer off: PR #54 (`allowBackup: false` + the expo-secure-store plugin's
   `dataExtractionRules`); needs a dev-client rebuild to reach the emulator.
   S2-3 and S2-8 must send `billing_anchor` (NOT NULL, no default); when the user moves a renewal earlier, the anchor
   must move too (check `billing_anchor <= next_renewal`). S2-3 SQLite schema: CHECK `currency in ('CAD','USD')`
   (rows from SQLite/sync reach `wasteTotal` unchecked) and cap `reminder_days` (e.g. 0–365, at most ~10 entries;
   the server column has no check either: add it in the follow-up ticket below).
2. Follow-up ticket before sync ships (from the S2-2 and S2-1 reviews): tie `subscriptions.plan_id` to `service_id`
   (composite FK + `check (plan_id is null or service_id is not null)`), a `trial_ends` check for trials, and a
   `reminder_days` range check.
3. Reminder scheduler (Sprint 3): `reminderDates` returns past instants too; callers drop those before `now`.
   Errors from billing carry raw values: report only the error class to Sentry, never the row.
4. S2-6 form: cap the price at a sane maximum (domain throws above 2147483647 cents). S2-7 list: cache one
   `Intl.DateTimeFormat` per time zone (billing.ts builds one per call; slow on Hermes). Check Hermes `Intl`
   IANA-zone support on the first device build that uses billing.
   Latent test trap: Pacific/Kiritimati skipped 1994-12-31, so the reminder properties can fail if their seed or
   generators change (start reminder years at 1997 or drop that zone then).
5. S2-4: seed `docs/catalog-services.md` and `supabase/seed/plans.csv` with EMPTY prices and cancel links (never guess
   them; the owner fills them from the providers' pages).

## Open before release (carried over from Sprint 1 reviews)
- Google button: system font, not Google Sans (Roboto on Android). Recheck the logo in a preview build (the dev build
  showed the light logo for a few seconds on the first dark switch while Metro served the image).
- Apple button text vs our label when the in-app language differs from the device language: check with VoiceOver on
  a device (`supportedLocales` needs a dev-client rebuild).
- Apple token revocation on deletion, in the `/delete-account` Edge Function (needs the Apple secret server-side).
- Staging email: the built-in Supabase mailer only sends to org members and is rate limited; set up SMTP before
  inviting testers (publishing-accounts.md).
- When `expo-updates` is added: `eas update` doesn't read the build `env` in `eas.json`, so move the Google IDs to
  EAS environment variables, or OTA updates will hide Google sign-in.
- Before the Google consent screen leaves Testing mode, revisit the skipped Google nonce check (ADR-015).
- `auth.audit_log_entries` keeps the email after deletion: purge on a schedule or state it in the privacy policy.
- Preview/production builds need their own Google OAuth clients and the final package name root.
- Check on a real device:
  - VoiceOver may cut off "Signed in." when the card re-renders (iOS).
  - The 500 ms focus-return delay is a guess at the sheet's fade-out; raise it if focus lands on the title on a slow phone.
  - TalkBack can drop a Back press sent before focus settles inside the sheet (a second Back closes it).
- The account card's `act` catch swallows thrown errors: once Sentry exists, report a fixed tag (no message, no user data).
- Follow-up (app config, main session): on Android a light/dark or font-scale change remounts the app ("not listed
  in android:configChanges"). Add `uiMode`/`fontScale` handling via app config + dev-client rebuild in a later ticket.
- Minor: Jest per-test timeout is 20 s.

## Blocked on the owner
- Confirm GitHub billing spending limit is $0 (docs/engineering/ci-budget.md).
- Final package name root (placeholder `com.subsnap.app` in app.config.ts): needed before the first Play upload.

## Local environment (this laptop)
- Emulator: `emulator -avd SubSnap_Lean -gpu swiftshader_indirect -no-boot-anim -no-audio` (host GPU rendering leaves
  the window black on Intel Iris Xe). If only ~1.5 GB RAM is free, cold boot with `-no-snapshot-load -memory 2048
  -cores 2`. Metro: `npx expo start --dev-client`. Owner notes: `docs/owner/` (gitignored).
- Stopped to free RAM: local Supabase (`npm run db:start` to restart) and the owner's automarket containers
  (`docker compose up` in that project).
- `android/local.properties` holds `cmake.dir` for CMake 3.31.6; re-add it after `npx expo prebuild --clean`.
- Local Supabase test account: `tester@example.test`. To start Metro against local Supabase, read `PUBLISHABLE_KEY`
  from `npx supabase status -o env` into `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (never print it) and set
  `EXPO_PUBLIC_SUPABASE_URL=http://10.0.2.2:54321`. For staging use `https://dviabtnikdpdhddmmzeg.supabase.co` and its
  publishable key, inline (never print it). The emulator drops fast `adb input text` keystrokes: type in short
  chunks. Reopen the app with `adb reverse tcp:8081 tcp:8081` and the
  `exp+subsnap://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8081` link.
- Google sign-in only works with the EAS dev APK (its signing key matches the Android OAuth client), not a local build.
- State left on 2026-12-25: everything stopped (local Supabase, Metro, emulator; `continuous-claude-postgres` left
  running, it belongs to the owner's Claude tooling). The emulator's EAS dev APK is still signed in to STAGING with
  the owner's Google account (TalkBack off, font 1.0, light mode). Agent worktrees under `.claude/worktrees/` remain
  (S2 ones hold the branches above; Jest ignores `.claude/`). Most S2 worktrees have `node_modules` junctions
  to the main checkout: `rmdir` the junction before removing a worktree (never delete through it).
  Checked again at the second stop (2026-12-25 evening): Metro, the emulator and local Supabase are not running.
  The emulator's dev build predates PR #54, so it still has backup on until a dev-client rebuild.
- Windows test notes: Git Bash's `TZ=` doesn't reach Node, so use PowerShell `$env:TZ`. A pre-commit hook blocks
  `git commit --no-verify`.
- Staging DB does not have the `billing_anchor` migration yet (PR #45 only merged it to main); push it with the
  migration step when staging is next updated. Never run the pgTAP suite against production.
- Jest from Git Bash with a lower-case `/d/...` path misreports the coverage threshold; run from `D:/...` (CI on
  Linux is unaffected).
  Local branches `backup/s1-7-pre-rebase` and `s1-7-rebased-local` (never pushed) are no longer needed; the owner can
  delete them.

## How auto-pause / auto-resume works
- Usage source: the statusline snapshot (terminal CLI) or, when it is missing or older than 60 s, the account usage
  endpoint (VS Code). Both write `.claude/state/usage.json`. PreToolUse hook `usage-guard.mjs` denies feature work at
  ≥ the threshold (80% default; owner set 95% via `SUBSNAP_USAGE_THRESHOLD`) of the 5-hour or weekly limit → update
  this file (Status: PAUSED), devlog entry, commit WIP on the feature branch, `node scripts/agent/pause.mjs` →
  Windows task `SubSnap-Resume` runs `scripts/agent/resume.ps1` 3 min after the reset and opens the coding agent in
  Windows Terminal with a resume prompt (unattended), titled `SubSnap · Sprint N · Auto-resume <date>`, and opens the
  project in VS Code. Every conversation is stored locally (`~/.claude/projects/D--Projects-subsnap/`); open it in VS
  Code from Past Conversations or the `vscode://anthropic.claude-code/open?session=…` link in
  `.claude/state/resume.log`, after the run has finished or paused (never two processes on one session).
- Cancel a scheduled resume: `Unregister-ScheduledTask -TaskName SubSnap-Resume`.

## Open questions for the owner
- License: the repo is public but **all rights reserved** (the default when no license is granted). Say if you want an
  open-source license (e.g. MIT, Apache-2.0) instead.
- Delete the archived private repo `subsnap-archive-private` once you no longer need the old history.
- OK for the dev agent to merge its own PRs (merge commit, branch kept) once CI + reviews are green (current practice), or require your approval?
