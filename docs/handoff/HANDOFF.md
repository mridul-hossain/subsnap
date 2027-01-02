# Handoff — current state

> Read this first in every session. Update it before you stop (and whenever the usage guard fires).
> Completed sprints: `docs/handoff/archive/sprint-NN.md` (frozen). Each sprint runs in a new conversation.

- **Status:** ACTIVE (resumed 2026-12-30 evening; S2-6 parts a, b and c (add screen) merged; edit screen built and reviewed, last fixes running, see "Next" 0, part d)  <!-- ACTIVE | PAUSED (usage limit) | BLOCKED (needs owner) -->
- **Updated:** 2027-01-01 (S2-4 code: #71, #73, #74, #75; S2-1 done: PRs #48–#50; S2-2 done: #45; v0.1.0 released; backup off: #54; S2-3 done: #57–#61; S2-5 code: #63–#66, #68)
- **Sprint:** 2 — Core tracking and catalog (weeks 5–6). Goal: add, edit and list subscriptions offline. Exit: 10
  subscriptions added offline sync to a second device. Board: `docs/sprints/sprint-02.md` (S2-1 to S2-9).
- **Branches in flight:** `feat/s2-6d-edit-screen` (worktree `s2-6d`). Merged and kept: the six S2-6 a/b PR branches
  and the ten `*/s2-6c-*` ones, with their sources `feat/s2-6a-form-logic`, `feat/s2-6b-form-foundation` and
  `feat/s2-6c-add-screen`. Keep, never merge: `feat/s2-3-local-db` (0346175)
  and `feat/s2-3-local-db-access` (f864db3), the S2-3 history the PRs copy their files from, plus `feat/s2-1-billing` (tests-only round the owner approved),
  `test/s2-1-billing-properties` (superseded by `chore/s2-1-billing-properties`, PR #50), local
  `test/s2-1-billing-properties-draft` and `tester/*` branches (incl. `tester/s2-3-*`, `tester/s2-5-a`, `tester/s2-5-b`),
  `feat/s1-7-signin-polish` (0b512b6), the four S2-5 PR branches, `fix/s2-5-empty-plans` (#68) and
  `tester/s2-5-fix`, `feat/s2-4-catalog-seed` (64d82dd, the reviewed S2-4 history), its three PR branches and
  `tester/s2-4-seed`. Worktrees kept (clean): `s2-4-seed`, `s2-4-ship`, `tester-s2-4`, `review-s2-4`, `tester-s2-5` (ad48dfd),
  `review-s2-5` (2fa1839), `agent-a98cb709274370f81` (`fix/s2-5-empty-plans`, 0e32be3).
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
- Usage guard limit is 95% (owner, `.claude/settings.local.json`). On 2026-12-29 it stopped a desktop-app session at
  80% instead (cause not checked); the owner sent `usage override`.
- **Releases** (2026-12-25, owner asked for industry practice): every sprint close is a SemVer minor release:
  `chore/release-vX.Y.Z` PR, annotated tag, GitHub Release (pre-release until 1.0.0 = first public store release).
  See CONTRIBUTING.md step 7. v0.1.0 = Sprint 1 close (5408bc8, Sprints 0+1); Sprint 2 closes as v0.2.0.

## Done
- Sprint 0 and Sprint 1 closed: see `docs/handoff/archive/sprint-00.md` and `sprint-01.md`. Sign-in (email code,
  Google on Android against staging), language picker, four-tab glass shell, account deletion, staging Supabase
  `subsnap-staging` (ref `dviabtnikdpdhddmmzeg`, Canada Central), EAS project and Android dev build.

## Next (in order)
0. **S2-6 add and edit form, in progress.** Parts a and b ship first, then the screens (c, d).
   - **a, form logic, and b, form foundation:** tested and reviewed (code, security, a11y/i18n: no blockers; observer
     GO after the tester's full pass, 1041 tests at b2f058c). Shipped as six PRs: #79 (search, anchor fix, `localDate`),
     #81 (validation), #82 (its tests), #80 (tabs, launch refresh, fields), #83 (its tests), #84 (date field).
     Check `gh pr list` for what is still open.
   - **Screens must:** put forms on `GlassCard` (error text is under 4.5:1 on the bare backdrop); clear `planId` when
     the service changes; handle a retired plan, or a service gone from the catalog, on edit; pass
     `today = localDate(now, timeZone)`; use `toPriceText` to pre-fill a plan price; pick a region when the device is
     in neither CA nor US; set `maxLength` on search and price, `decimal-pad` on price; block a double save; show a
     translated fallback for an unknown error message; keep names and amounts out of error text.
   - **Follow-ups:** `sitemap: false` for expo-router plus a translated `+not-found` before any store build;
     `parseDate` errors contain the raw date (fix before Sentry); a stored price over 99,999.99 blocks every edit
     (S2-8); disabled state and hints on choice, switch and date fields; a title for the `(tabs)` group; French "1er".
     Before iOS ships: an empty date field takes today on opening (add a Done button).
   - **c, add screen: merged 2026-12-31** as #87 to #96, each on green CI, after an emulator pass with TalkBack in
     English and French, dark mode and 200% text. Observer GO. 1279 Jest tests.
     - Follow-ups: when the text under Price is off screen (200% text), TalkBack does not speak it, likely also when a
       currency or cycle change clears the plan (fix idea: `announceForAccessibility` instead of the live region on
       Android). Texts for plans without a price have two small gaps, but such plans can't occur today. Refresh and
       save in the same instant can store a dropped service id: S2-7 needs a fallback name.
     - After a save the Subscriptions tab shows no list yet: release c together with S2-7.
   - **d, edit screen: built, not merged.** Branch `feat/s2-6d-edit-screen` (worktree `s2-6d`), route
     `src/app/edit/[id].tsx`, shared route code in `form-route.tsx`. At dfe6a1b: 1451 Jest tests, tester PASS (two
     plan bugs found and fixed there), security GO, code and a11y/i18n no blockers. Left, in order:
     1. Fix round from the reviews (developer, started 2027-01-01): re-tapping the selected plan must not change the
        price; the plan picker must not vanish; a failed catalog re-read must not count as a removal; clearer texts for
        a service without a name; not-found button clears an old "Changes saved.".
     2. Tester recheck (covers dfe6a1b too) and short review rechecks of the fix round.
     3. Emulator pass by the main session, with and without TalkBack, EN/FR, dark, 200% text. Open it with
        `subsnap-dev://edit/<id>`; no screen links to it yet. Decide there whether the not-found text needs focus or an
        announcement. Then the observer and the PRs in order, each under 400 lines.
     - **For S2-7:** a link that opens a second edit over a changed form loses the first one's typing when the second is
       saved or not-found is left (ask before discarding). Local rows are not scoped to an account, so settle that
       before the list shows them (S2-8 blocker; also close an open edit and reset `useSubscriptionSaved` when the
       account changes). A row deleted while its edit is open only says "try again".
     - By design: a row with both a service and its own name shows its own name if the service is removed.
     - When Sentry is added: scrub URLs and route params, drop console breadcrumbs (Expo Router can print them).
   - **Rule (owner asked on 2026-12-29):** every UI change is seen on the emulator before it merges.
   - **Emulator how-to:** start Metro with `CI=1 npx expo start --dev-client` from the main checkout on a detached
     feature commit (the file watcher times out with this many worktrees). Turn off the keyboard's stylus sheet with
     `adb shell settings put secure stylus_handwriting_enabled 0` (delete the setting afterwards). TalkBack is
     installed; "Display speech output" is on in its developer settings. It ignores `adb shell input`: send touches with
     `adb emu event mouse x y 0 1` and `... 0 0`. If the whole emulator goes black, reboot it (low memory).
   - Follow-up: 20 moderate `npm audit` advisories in test and build tooling (none high); don't use `--force`.
   - Choices told to the owner: renewal today or later (an unchanged old date may stay on edit), trial ends on or
     before the renewal, price up to 99,999.99, "1,299" rejected as ambiguous, no new dependency (`@expo/ui` picker).
     Cancel links and logos (US-01) wait for catalog data and the US-04 guide.
   - Known limit: Android's date dialog follows the device's language, not the one chosen in the app.
   **S2-4 code merged 2026-12-29:** #71 (category CHECK, unique `lower(name)`), #73 (`supabase/seed.sql`, 165
   services), #74 (seed-rule tests; 172 pgTAP), #75 (CI applies the seed twice). #72 updated `node-forge` to 1.6.0 because
   a new advisory failed CI's audit on every PR. Still open:
   - **Owner:** fill the prices and cancel links in `supabase/seed.sql`. How-to, open questions and bundles:
     `docs/catalog-services.md`. The same PR must update the first three tests in `catalog-seed-rules.test.sql`,
     which fail by design once real data exists.
   - **Staging has neither the migration nor the seed.** Route and the checks to run first: `docs/catalog-services.md`.
   - **Engine sprint (suggestion and research findings):** rotate uses an allow-list of substitute categories (never
     telecom, utilities, vpn, password-manager, antivirus, cloud-storage, shopping, productivity, finance,
     health-fitness, home-security, gym, other); extend the essential guard to rotate and waste; model bundles per
     plan tier; map 'dating' to 'other' in analytics (Law 25).
   - A GitHub re-run tests the PR against the `main` it first saw. To test against a newer `main`, close and reopen
     the PR.
1. S2-5 code merged 2026-12-27: PRs #63–#66, back to back, CI green on each (code review GO on all four, security
   GO after a fix round, observer GO; main's `src` equals the tested 2fa1839). `refreshCatalogAtLaunch()`
   (`src/state/db/catalog.ts`) refreshes when the cache is 7+ days old, keeps the old cache offline, on any error,
   on an empty services list, on an empty plans list while a plan is cached (#68), on a count mismatch, or when no service row could be written; one attempt
   per launch, never rejects, logs nothing. Migration 2 rebuilt the catalog tables with `fetched_at` ISO, https-only
   (`GLOB`, case-sensitive) links, server enums, JSON shapes and length caps (local only: the server has no caps,
   so an over-long server value is skipped on the phone).
   Still open, in order:
   - **Wiring: done** (#80): the root layout calls `refreshCatalogAtLaunch()` once after the first render.
   - **#68 (2026-12-27, owner: "fail only if plans would vanish"):** an empty plans list is accepted while no plan
     is cached, so S2-4's service names cache before any price exists. Known limits: if the server removes every
     plan on purpose, the phone keeps its plans and retries each launch; a shorter server reply still deletes the
     rows it leaves out (optional guard: refuse a refresh that removes most cached rows).
   - **`cancel_steps` = array of `{ "en", "fr" }` (owner, 2026-12-27; comment in migrations.ts, #68).** Only the
     JSON-array shape is enforced: S2-6 must check each step (object, string `en`/`fr`, length cap), render plain
     text and skip bad steps.
   - **S2-6 links:** re-parse every catalog link with `new URL()`, require `protocol === 'https:'` before opening.
   - **Measure on a device after S2-4:** drizzle's unfinalized statements (about 3 per row, held for the session),
     the synchronous replace on the JS thread, and the 1000-row `max_rows` cap: plans (services × regions × cycles)
     hit it first, and then the count check makes every refresh fail quietly, so page plans before that.
   - The SQLite 3.53.3 replay tool is gone (only `log-setup.js` and `compare.js` remain in the scratchpad), so
     S2-5 was tested on 3.47 (local) and 3.54 (CI) only.
2. S2-3 done 2026-12-26: PRs #57–#61, merged back to back (CI and every review green). Main's `src/state/db`
   equals the reviewed f864db3 except fc0054c, which drops a test of how SQLite treats a `24:00` time (3.47 in local
   Node keeps it, 3.54 in CI's Node 22.24 rolls it over; `toISOString` never writes it). Next: S2-5 (catalog cache,
   stored in the S2-3 tables), with S2-4 (seed with EMPTY prices) alongside.
   What S2-3 does: migration 1 (STRICT tables, CHECKs on every column incl. strict JSON and ISO timestamps; refuses a
   database from a newer app version), drizzle schema, `getLocalDb` (closes the DB if init fails), and
   create/update/softDelete/listSubscriptions, each write plus its id-only `sync_queue` row in one transaction.
   Owner answers applied: any renewal edit re-anchors (resending the same date doesn't; an explicit anchor wins),
   the list keeps all non-deleted rows (S2-7 groups by status), nullable `owner_id` that only S2-8 may set.
   S2-6 form: leave `billingAnchor` out of the patch when the renewal changes, or the old anchor wins (and an
   earlier renewal fails the CHECK). `fetched_at` got its format CHECK in migration 2 (S2-5); S2-8: `queued_at` has
   none yet (no writer): add one in a new migration with the writer. Measure on the emulator: drizzle never
   finalizes prepared statements in expo-sqlite (memory over a session); WAL and a real file upgrade are untested.
   S2-7: `useLiveQuery` needs `enableChangeListener: true` in `client.ts`; `editable()` claims to return the
   caller's full type (review nit: narrow it or comment it). Root layout should call `getLocalDb()` at start (frontend, with S2-6/S2-7).
   Android backup and transfer off: PR #54 (`allowBackup: false` + the expo-secure-store plugin's
   `dataExtractionRules`); needs a dev-client rebuild to reach the emulator.
   S2-8 (security review, enforce on the server, never trust the phone): `user_id` defaults to `auth.uid()` with RLS
   `USING`/`WITH CHECK (user_id = auth.uid())` and no column grant on it; never send local `owner_id` as `user_id`;
   pgTAP test that account B's upsert with account A's row id fails; push only rows whose `owner_id` is the
   signed-in user, rows with NULL only after the owner-approved prompt (which sets `owner_id` in the same
   transaction), never another account's; push an explicit column list; a queued delete becomes a server soft
   delete; sign-out and "delete my data" hard-delete local rows and the queue (consider `secure_delete`/`VACUUM`).
   When iOS resumes: expo-sqlite's file is under `Documents/SQLite`, which iCloud backs up: exclude it.
2. Follow-up ticket before sync ships (from the S2-2 and S2-1 reviews; the server checks are looser than the
   local ones, so an S2-8 pull could be rejected on the phone): tie `subscriptions.plan_id` to `service_id`
   (composite FK + `check (plan_id is null or service_id is not null)`), a `trial_ends` check for trials, and a
   `reminder_days` range check.
3. Reminder scheduler (Sprint 3): `reminderDates` returns past instants too; callers drop those before `now`.
   Errors from billing carry raw values: report only the error class to Sentry, never the row.
4. S2-6 form: cap the price at a sane maximum (domain throws above 2147483647 cents). S2-7 list: cache one
   `Intl.DateTimeFormat` per time zone (billing.ts builds one per call; slow on Hermes). Check Hermes `Intl`
   IANA-zone support on the first device build that uses billing.
   Latent test trap: Pacific/Kiritimati skipped 1994-12-31, so the reminder properties can fail if their seed or
   generators change (start reminder years at 1997 or drop that zone then).
5. S2-4 prices and cancel links: the owner fills them in `supabase/seed.sql` (see `docs/catalog-services.md`).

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
- Minor: Jest per-test timeout is 20 s. `collectCoverageFrom` covers only src/domain and src/i18n (add src/state).
- `npm audit`: 20 moderate (glob/minimatch via jest and expo build tooling, already on main); the fix needs a major
  Jest upgrade: separate chore, check SDK 58 first.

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
- Staging DB does not have the `billing_anchor` (PR #45) or catalog category (PR #71) migrations yet; push them with the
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
