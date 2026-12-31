# Changelog

All notable changes to SubSnap are recorded here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
versions follow [SemVer](https://semver.org/).

## [Unreleased]
### Added
- Billing logic: next renewal dates (no month-end drift), monthly equivalents, the monthly total spent on rarely
  used subscriptions, and 9:00 local reminder times that hold across daylight-saving changes.
- Subscriptions are stored on the phone and work without an account; each change is queued for sync. The edit
  and list screens come next.
- Add a subscription, free trial or bill by hand, even offline: pick a service or type any name, then set the
  price, billing cycle and renewal date (English and French).

### Changed
- Android no longer copies SubSnap's data to your Google Drive backup or to a new phone during setup. Your data
  stays on the phone, and with an account it is kept in sync on our server instead.

## [0.1.0] - 2026-12-24
Sprints 0 and 1. Pre-release: Android development builds only, not in a store.

### Added
- Project scaffold: Expo SDK 58, Expo Router, strict TypeScript, ESLint/Prettier, Jest, commitlint.
- i18n foundation for en-CA, en-US and fr-CA.
- Money helpers (integer cents, per-currency totals, locale formatting).
- Build variants (development, preview, production) and EAS profiles.
- Engineering docs: PRD, recommendations spec, architecture, ADR-001 to ADR-013, data inventory.
- CI on GitHub Actions within the free-tier budget.
- Agent tooling: usage guard with handoff and auto-resume, review subagents, skills.
- Supabase schema with row-level security on every table, pgTAP tests and a DB CI job.
- README, contributing guide, security policy and third-party notices; the template MIT license was replaced
  with the project's own all-rights-reserved notice.
- Four-tab app shell (Home, Subscriptions, Savings, Settings) in English and French, with the system tab bar
  (Liquid Glass on iOS 26). Settings shows the app version.
- Design tokens for light and dark mode with WCAG 2.2 AA contrast enforced by tests, and a glass surface that
  respects Reduce Transparency.
- Liquid Glass look: soft gradient backdrop with frosted cards on every tab.
- Language picker in Settings (device language, English (Canada), English (US), Français (Canada)). The choice
  is saved on the device and used from the next launch.
- Settings shows an Account card: without an account, the app works fully and your subscriptions stay on the
  phone.
- Sign in or create an account with your email: SubSnap emails a 6-digit code (no password, no link). You stay
  signed in after closing the app, and you can sign out from Settings.
- Continue with Apple (iPhone) or Google in Settings, as well as email. Google works on Android (tested against the
  staging server); Apple waits for an Apple Developer account.
- The Google button follows Google's design in light and dark mode and shows its text in the language chosen in
  the app.
- Screen readers say "Signed in." after you sign in, and after you cancel deleting your account, focus goes back
  to the Delete account button.
- Delete your account from Settings: one confirmation, then your account and everything saved to it are removed
  right away.

### Changed
- `npm run android` and `npm run ios` build and run the development client.
- Agent auto-resume names its conversation by sprint and also opens the project in VS Code; finished sprint
  handoffs are archived in `docs/handoff/archive/`.

### Removed
- Expo starter screens and components.

[Unreleased]: https://github.com/mridul-hossain/subsnap/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/mridul-hossain/subsnap/releases/tag/v0.1.0
