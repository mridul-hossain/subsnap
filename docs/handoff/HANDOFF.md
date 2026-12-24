# Handoff — current state

> Read this first in every session. Update it before you stop (and whenever the usage guard fires).
> Completed sprints: `docs/handoff/archive/sprint-NN.md` (frozen). Each sprint runs in a new conversation.

- **Status:** ACTIVE (session 9, owner resumed after the weekly reset)  <!-- ACTIVE | PAUSED (usage limit) | BLOCKED (needs owner) -->
- **Updated:** 2026-12-27 (resumed: emulator made safe, finishing the S1-7 polish branch)
- **Emulator safety:** on this emulator `adb shell input tap` bypasses TalkBack and presses controls directly: never tap
  blindly near the delete sheet (use the tester's console-touch script `scratchpad\tester\ctap.py`). On resume
  2026-12-27 TalkBack was turned off and the open delete sheet closed with system Back; the account is intact.
  TalkBack's notification permission was denied by a stray tap (undo:
  `adb shell pm clear-permission-flags com.google.android.marvin.talkback android.permission.POST_NOTIFICATIONS user-set user-fixed`).
- **S1-7 polish status 2026-12-24:** branch HEAD `f8ccea7` (pushed; all five review fixes in; 179 Jest tests, typecheck,
  lint, Prettier pass). TalkBack focus return PASSES in English: 2 clean runs each for Cancel and Back put the ring on
  Delete account; event logs show TYPE_VIEW_HOVER_ENTER on Delete account (one Back event run logged none,
  unexplained; re-run it). Still to run: French focus run, Google logo node + busy look in light/dark, then the
  observer and the PR. Note: `uiautomator events/dump` switch TalkBack off while capturing, so ring and event log
  need separate runs. Branch is NOT rebased on main (a rebase needs a force-push; not needed for a merge-commit PR).
  Local-only branch `s1-7-rebased-local` can be deleted. Metro runs from the polish worktree (PID 6820).
- **Follow-up (app config, main session):** on Android a light/dark or font-scale change remounts the app ("not listed
  in android:configChanges"); it broke Google's native button (now removed). Add `uiMode`/`fontScale` handling via
  app config + dev-client rebuild in a later ticket.
- **Sprint:** 1 — Auth and app shell (docs/sprints/sprint-01.md). Owner: sign-in is required; finish S1-6 and S1-7
  in Sprint 1 (no sprint close yet).
- **Branch in flight:** `feat/s1-7-signin-polish` (pushed, HEAD `f8ccea7`, no PR yet; worktree
  `.claude/worktrees/agent-acbb1aa76d07a57fc`). `main` is at PR #34. Main's history was rewritten once on 2026-12-22 (see Done).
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
- PR #32 (merged): Google sign-in verified on Android against staging, handoff records.
- PR #33 (merged), owner rule 2026-12-23 ("no other name should use as contributor or author than me Md Mridul
  Hossain"): CI step "Commit authors (owner only)" fails a PR whose commits are not authored by the owner's noreply
  identity or carry `Co-authored-by` / "Generated with [" lines. Fails closed (pipefail + commit count). Tested: PR #2
  fails, #30/#32 pass. The owner deleted branch `dependabot/github_actions/actions-5989ce7648` (a project deny rule
  blocks branch deletion by the agent). The API and Insights list only the owner; the repo-page Contributors box
  still shows Dependabot from GitHub's cache. If it persists, the owner contacts GitHub Support (message drafted in
  the 2026-12-23 conversation: refresh the contributors cache, drop `refs/pull/2/head` for old commit `078dd7e`).
- **No Apple Developer account (owner, 2026-12-22: "Avoid apple developer account as I don't want to spend
  money").** Android-first. iOS builds, TestFlight, Sign in with Apple setup and App Store release are deferred, not
  blocked; the iOS code paths stay (they cost nothing). Don't plan work that needs the account.

## In progress
- S0-11 accounts: Expo, Supabase and Google Cloud exist. Apple Developer: not buying (deferred). Still open (owner
  decides, ask first): Google Play (US$25 once, only needed for store release), RevenueCat, Sentry (free tiers).
- Google sign-in on Android: VERIFIED 2026-12-23. EAS dev APK on the emulator, Metro pointed at staging, owner signed
  in with their Gmail; the Account card shows "Signed in as" and staging has 1 user with 1 Google identity
  (read-only count, no emails printed). Usage guard limit raised to 95% by the owner (`.claude/settings.local.json`).
- S1-7 polish, branch `feat/s1-7-signin-polish` (IN PROGRESS, stopped by the owner 2026-12-23):
  - Done: custom Google pill button (owner chose "Pill, Google light/dark"): Google brand colours as theme tokens,
    official G logo cropped unaltered from Google's `signin-assets.zip` (owner approved the download) into
    `assets/images/google-g-{light,dark}{,@2x,@3x}.png`, label = visible text ("Continue with Google" /
    "Continuer avec Google"), grows with font scale. "Signed in." / "Connexion réussie." announcement after
    Apple/Google sign-in. Delete dialog focus return 500 ms after close: Android `viewHoverEnter` (RN 0.88's `focus`
    is TYPE_VIEW_FOCUSED, which TalkBack ignores), iOS `focus`. 178 Jest tests pass; typecheck, lint, Prettier clean.
  - Device (tester, emulator): light/dark incl. runtime switch, French, font 1.3/2.0, Google sign-in: PASS. The
    native `GoogleSigninButton` was dropped (it vanished on theme switch, ignored the app language).
  - TalkBack focus return with `viewHoverEnter`: NOT confirmed. One uncontrolled run landed on Delete account; the
    clean Cancel/Back runs were stopped by the owner. Retest first. If it fails: native
    `performAccessibilityAction(ACTION_ACCESSIBILITY_FOCUS)` (needs a module; ask the owner).
  - Reviews: reviewer, security-reviewer, a11y-i18n-reviewer all found NO blockers. Fixes to batch to the
    frontend-developer: (1) SHOULD-FIX announce "Signed in" after email-code sign-in too; (2) try/finally in the card's
    `act` helper so busy always clears; (3) logo `accessible={false}` + `importantForAccessibility="no"`; (4) comment
    that the 0.38 opacity disabled look is Google's rule, an exception to PillButton's; (5) drop the stale "native
    button" test comment; optional: `fontWeight` into `GoogleButtonSize`, "Session ouverte." wording.
  - Then: tester retest, observer check, PR (merge commit), records (HANDOFF, devlog, sprint board, ADR-015 line 7
    still says the old button text).
- S0-12: Android done; iPhone deferred (no Apple account). Preview/production builds need their own Google clients
  and the final bundle ID root.

## Open before release (from the S1-6/S1-7 reviews)
- Google button branding: done on the S1-7 polish branch except the font (system font, not Google Sans; Roboto
  on Android). Recheck the logo in a preview build (dev build showed the light logo for a few seconds on the first
  dark switch while Metro served the image).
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
- Minor: Jest per-test timeout is 20 s. (Sign-in announcement and delete focus return are on the polish branch.)
- Local branch `backup/s1-7-pre-rebase` (never pushed) is no longer needed; the owner can delete it.

## Next (in order)
1. Finish `feat/s1-7-signin-polish` (see In progress): TalkBack retest, batched review fixes, tester, observer, PR.
2. Owner decides whether to close Sprint 1 (owner chose to keep it open on 2026-12-23).
3. Sprint 2 (new conversation): seed `docs/catalog-services.md` and `supabase/seed/plans.csv` with EMPTY prices (never guess prices).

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

- State left on 2026-12-23: emulator `emulator-5554` runs the EAS dev APK, signed in to STAGING with the owner's
  Google account; TalkBack turned off, font 1.0, light mode. Metro may still run from the polish worktree (port
  8081) using a `node_modules` junction in that worktree and `EXPO_OVERRIDE_METRO_CONFIG` from the session scratchpad
  (tester's `metro.sh`); stop it and remove the junction (`rmdir`) before deleting the worktree. Restart Metro from
  the main checkout with the staging variables inline (never print the key).

## Blocked on the owner (cannot be done by the dev agent)
- S0-11 accounts not yet decided: Google Play Console (US$25 once), RevenueCat, Sentry. (Expo, Supabase and Google
  Cloud are done; Apple Developer is not being bought.)
- Confirm GitHub billing spending limit is $0 (docs/engineering/ci-budget.md).
- Final bundle ID root (placeholder `com.subsnap.app` in app.config.ts).

## How auto-pause / auto-resume works
- Usage source: the statusline snapshot (terminal CLI) or, when it is missing or older than 60 s, the account usage
  endpoint (VS Code). Both write `.claude/state/usage.json`. PreToolUse hook `usage-guard.mjs` denies feature work at
  ≥ the threshold (80% default; owner set 95% via `SUBSNAP_USAGE_THRESHOLD`) of the 5-hour or weekly limit → update this file (Status: PAUSED), devlog entry, commit WIP on the feature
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
- GitHub repo-page Contributors box still shows Dependabot (cache): contact GitHub Support if it stays.
- iPhone: run the app on your iPhone with Expo Go, or wait for the Apple Developer account and an EAS development build?
