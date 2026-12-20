# Contributing

This guide describes how a change moves from an idea to production in SubSnap. It applies to every change, including
documentation.

## Workflow

1. **Plan.** Work comes from the [sprint board](docs/sprints/) as tickets that meet the Definition of Ready in the
   [product requirements](docs/prd.md): a clear user story, acceptance criteria, and English and French copy for any
   user-facing text.
2. **Branch.** We use trunk-based development, and `main` is always releasable. Create a short-lived branch from `main`:

   | Prefix | Use for |
   | --- | --- |
   | `feat/` | New user-facing behaviour |
   | `fix/` | Bug fixes |
   | `chore/` | Tooling, dependencies, refactoring without a behaviour change |
   | `docs/` | Documentation only |

3. **Build.** Write tests first for domain logic. Keep pull requests small (under 400 changed lines). Commit messages
   follow [Conventional Commits](https://www.conventionalcommits.org/) (`type(scope): summary`), which commitlint enforces
   on every commit.
4. **Verify locally** before you push:

   ```bash
   npm run typecheck && npm run lint && npm run format:check && npm test
   npm run db:test   # when the change touches supabase/
   ```

5. **Review.** Open a pull request with the template and complete its Definition of Done checklist. Before merging:
   - CI must be green: `Typecheck, lint, test`, plus `Migrations, lint, RLS tests` for database changes.
   - A security review must report no blockers. UI changes also need an accessibility and localization review, and
     changes to the recommendations engine also need a rules review.
   - Every review conversation must be resolved.
6. **Merge.** Merge with a merge commit; squash and rebase merges are disabled. Branches are kept after merging so
   every change can be traced back to its individual commits. Record user-visible changes under *Unreleased* in the
   [changelog](CHANGELOG.md) and add an entry to the [engineering log](docs/devlog/).
7. **Release.** Versions follow [Semantic Versioning](https://semver.org/) and are tagged `vX.Y.Z`. Store builds are
   produced with EAS Build and submitted with EAS Submit. JavaScript-only fixes may ship through EAS Update on the
   `preview` and `production` channels.
8. **Operate.** Crashes are tracked in Sentry and product analytics in PostHog (opt-in only). Incidents and their
   follow-up actions are recorded in the engineering log.

## Engineering standards

- **Money** is stored as integer cents plus an ISO 4217 currency code (`src/domain/money.ts`). Never add amounts in
  different currencies together.
- **Dates:** renewal dates are calculated in the user's time zone.
- **Domain logic** lives in `src/domain`: pure, deterministic and fully unit-tested. Screens stay thin.
- **Database:** every new table needs row-level security, an owner-only policy, explicit least-privilege grants and a
  pgTAP test. Default privileges give the app's roles no access, so a table without grants is unreachable.
- **Accessibility:** every pressable element has an accessibility role and a localized label. Touch targets are at least
  44 pt, and layouts must support font scaling.
- **Localization:** no hard-coded user-facing strings. Every key exists in `en-CA`, `en-US` and `fr-CA`.
- **Dependencies:** install Expo and React Native packages with `npx expo install` so versions match the SDK. Explain
  every new dependency in the pull request.

## Security rules

- Never commit secrets: `.env*` files, keystores, `.p8`, `.p12` or `.jks` files, or service-role keys. Never put a secret
  in an `EXPO_PUBLIC_*` variable; these are bundled into the app.
- Never log personal data, such as email addresses or amounts tied to service names, to the console, Sentry or
  analytics.
- Never push directly to `main`, and never force-push a shared branch.

Report vulnerabilities privately, as described in [SECURITY.md](SECURITY.md).
