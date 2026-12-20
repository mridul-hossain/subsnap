---
name: release
description: Build and submit checklist for SubSnap; every step asks the owner first
---
Ask before each step; stop on any failure.
1. Confirm main is green in CI and CHANGELOG.md has the release section; bump version (SemVer) in app.config.ts.
2. Tag vX.Y.Z and push the tag (ask).
3. `npx eas-cli@latest build --profile production --platform all` (ask: spends EAS build credits).
4. Smoke-test the builds (TestFlight / Play internal) against the manual QA checklist in docs/prd.md.
5. `npx eas-cli@latest submit --platform ios --latest` and android (ask).
6. Configure phased release / staged rollout 10% -> 50% -> 100%. Record everything in docs/devlog.
