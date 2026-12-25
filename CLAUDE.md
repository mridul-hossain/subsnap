# SubSnap — Claude project guide

@AGENTS.md

## Product
SubSnap tracks subscriptions, free trials and bills for users in Canada and the US (EN + FR-CA).
Core promise: reminders before renewals and trial ends, one-tap cancel guides, and smart suggestions
(cancel, keep, downgrade, upgrade, switch to annual) with reasons and yearly savings.
v1 data entry = manual + service catalog + on-device OCR. NO bank linking, NO email scanning in v1.
Specs: docs/prd.md, docs/recommendations.md, docs/architecture.md, docs/adr/.

## Stack
- Expo SDK 58 (React Native 0.88), TypeScript strict, Expo Router (file-based routes in src/app/)
- State: Zustand (UI), TanStack Query (server). Local DB: expo-sqlite (+ Drizzle). Tokens: expo-secure-store only.
- Backend: Supabase (Postgres + RLS, Auth, Edge Functions in supabase/functions, pg_cron)
- Payments: RevenueCat. Crashes: Sentry. Analytics: PostHog (opt-in only). i18n: i18next (en-CA, en-US, fr-CA).

## Commands
- Start: `npx expo start --dev-client` | Typecheck: `npm run typecheck` | Lint: `npm run lint`
- Tests: `npm test` | Agent tooling tests: `npm run test:agent` | E2E: `maestro test .maestro`
- DB: `npm run db:start`, `npx supabase migration new <name>`, `npm run db:test`, `npm run db:types`
- Builds: `npx eas-cli@latest build --profile development|preview|production --platform android` (ios deferred: no Apple Developer account)

## Conventions
- Money = integer cents + ISO currency (src/domain/money.ts). Never mix currencies in one total. Renewal dates use the user's time zone.
- Domain logic lives in src/domain (pure, fully unit-tested). Screens stay thin.
- Every new table: RLS enabled + owner-only policy (user_id = auth.uid()) + explicit least-privilege GRANTs (default privileges give clients nothing) + pgTAP test.
- Every Pressable has accessibilityRole + accessibilityLabel (EN/FR). Never hard-code user-facing strings.
- Visual language = iOS Liquid Glass (ADR-014; owner reference in docs/owner/glass-ui-reference.webp): frosted glass
  cards, search field, chips, tab bar and sheets over an app-owned soft gradient backdrop; large light titles; denser
  glass for forms/amounts; frosted token fallback on Android and iOS < 26.
  Reduce Transparency => solid; WCAG 2.2 AA contrast; 44 pt targets; Dynamic Type; light + dark. Follow Apple HIG on
  iOS and platform conventions on Android. Style values come from theme tokens only.
- Conventional Commits. Small PRs (under 400 changed lines).

## Recommendations engine (src/domain/recommendations)
- Pure, deterministic, offline: no network, no React, no Date.now() inside rules (inject now and cfg).
- Rules return reason codes, never free text; every code needs EN + FR strings.
- Never suggest cancelling an essential subscription; never suggest a plan that fails the user's stated needs.
- Unknown needs default to the current plan's features. Phone usage can only raise the usage estimate.
- Catalog prices older than 90 days => confidence 'low' and "about" wording.
- Thresholds live in rules.v1.json; bump ruleVersion whenever a rule or threshold changes.
- Raw Android usage (usage_daily) stays on the device: never sync it, log it or send it to analytics.
- Never invent plan prices or features: leave a TODO for the owner to fill from the provider's page.

## Rules (do / don't)
- DO write tests first for domain logic; run typecheck + lint + jest before saying "done".
- DO use `npx expo install` (not npm install) for Expo/RN packages.
- DON'T read or print .env files, keystores or service-role keys. DON'T put secrets in EXPO_PUBLIC_* vars.
- DON'T add dependencies without saying why and checking SDK 58 compatibility.
- DON'T claim automatic iOS usage tracking anywhere (it isn't possible).
- DON'T log personal data (emails, amounts tied to service names) to the console, Sentry or analytics.

## Working agreements (SDLC, handoff, usage, CI budget)
- Start of every session: read docs/handoff/HANDOFF.md, then the latest docs/devlog entry.
- Branch per ticket: feat/*, fix/*, chore/*, docs/* off main. Open a PR with the template; merge with a merge commit (never squash, never delete the branch) only after CI is green
  and the security-reviewer (plus a11y-i18n-reviewer for UI, suggestion-reviewer for engine changes) found no blockers.
- Never push to main directly, never force-push.
- Log every working session in docs/devlog/YYYY-MM.md (newest first) and user-visible changes in CHANGELOG.md.
- Keep docs/handoff/HANDOFF.md current at the end of every session and whenever you stop.
- Sprint close: cut the release first (CONTRIBUTING.md step 7: `chore/release-vX.Y.Z` PR bumping the minor
  version and the CHANGELOG, then an annotated tag and a GitHub pre-release until 1.0.0). Then copy the final
  HANDOFF.md to docs/handoff/archive/sprint-NN.md (frozen), start the next sprint's
  HANDOFF.md fresh (carry over only open items), then stop and ask the owner to start a NEW conversation for the
  next sprint. Name conversations `SubSnap · Sprint N · <topic>` (auto-resume does this itself).
- Usage guard: a PreToolUse hook denies feature work once the 5-hour or weekly Claude usage reaches 80%.
  When it fires: update HANDOFF.md (status PAUSED), add a devlog entry, commit WIP on the feature branch,
  run `node scripts/agent/pause.mjs`, and end the turn. A scheduled task reopens Claude after the reset.
- GitHub Actions budget (public repo, Free plan: minutes are free now, 2,000 min/month if it goes private): see
  docs/engineering/ci-budget.md.
  No macOS runners, no scheduled workflows, no EAS builds from CI without the owner's go-ahead.

### Development group (default until 2027-01-03)
Work is split into the five subagents in .claude/agents/; the main session coordinates (assigns tickets, merges).
- frontend-developer: src/app, src/components, src/hooks, src/constants, src/i18n, src/global.css, assets/,
  src/types/expo-types.d.ts. backend-developer: supabase/, src/domain, src/state, the rest of src/types.
- Main session owns docs/ (incl. sprints, ADRs, HANDOFF, devlog), CHANGELOG.md, scripts/, .claude/, .github/ and root
  config (app.config.ts, eas.json, package.json/lock, jest/, __mocks__/); developers propose changes there in their
  report. Developers never add dependencies: the main session runs `npx expo install`.
- Developers write tests alongside their code (TDD for domain logic). The tester runs afterwards, never in parallel
  on the same branch, adds or extends tests and fixtures, and edits nothing else. Two agents never write the same files.
- Flow: ticket -> frontend/backend developer -> tester -> reviewer (+ security-reviewer always; a11y-i18n-reviewer
  for UI; suggestion-reviewer for engine changes) -> observer check -> main session merges. Reviewer or observer
  blockers go back to the developer, then the tester runs again.
- Read-only (reviewer, observer) and tests-only (tester) are enforced by instructions, not hooks: the observer checks
  that tester commits touch only test paths and that reviewer/observer made no commits.
