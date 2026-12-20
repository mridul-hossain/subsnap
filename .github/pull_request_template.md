## What and why
<!-- Ticket / user story (e.g. US-01, S0-10) and a short summary. -->

## How it was tested
- [ ] `npm run typecheck` · `npm run lint` · `npm test` pass locally
- [ ] Device/emulator check (if UI): Android ☐ iPhone ☐

## Definition of Done
- [ ] Acceptance criteria met
- [ ] Tests added/updated; coverage targets hold (src/domain ≥ 90%, recommendations ≥ 95%)
- [ ] EN + FR strings added; no hard-coded user-facing text
- [ ] Accessibility labels, 44 pt targets, font scaling checked (UI)
- [ ] RLS + pgTAP tests for any new table; migration runs on a fresh DB
- [ ] No secrets or personal data in code, logs, Sentry or analytics
- [ ] Rule changes bump `ruleVersion` and pass golden personas
- [ ] security-reviewer run (+ a11y-i18n-reviewer for UI, suggestion-reviewer for engine): no blockers
- [ ] Docs / ADRs / CHANGELOG / devlog updated
