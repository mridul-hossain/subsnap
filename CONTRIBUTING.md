# Contributing (SDLC)

1. **Plan** — work comes from the sprint board (docs/sprints/) as tickets meeting the Definition of Ready (docs/prd.md).
2. **Branch** — trunk-based: `main` is always releasable. Short-lived `feat/*`, `fix/*`, `chore/*`, `docs/*` branches.
3. **Build** — tests first for domain logic; small PRs (< 400 changed lines); Conventional Commits (enforced by commitlint).
4. **Review** — open a PR with the template. Run the security-reviewer subagent (plus a11y-i18n-reviewer for UI and
   suggestion-reviewer for engine changes). CI must be green.
5. **Merge** — squash merge; delete the branch. Update CHANGELOG.md (Unreleased) and the devlog.
6. **Release** — SemVer tags `vX.Y.Z`; EAS builds and store submission follow `.claude/skills/release/SKILL.md`.
   JS-only fixes may ship via EAS Update channels `preview` / `production`.
7. **Operate** — Sentry, PostHog (opt-in), uptime/cron heartbeat; incidents logged in docs/devlog.

Never commit secrets (.env*, keystores, .p8). Never push to `main` directly or force-push.
