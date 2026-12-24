# Accounts to create when publishing

The owner decided on 2026-12-24 to create these accounts only when publishing the app, not before. Each one is
created by the owner. The dev agent never types passwords or payment details, and it asks before changing any of
these accounts. Secrets go into EAS or Supabase secrets, never into the repo or `EXPO_PUBLIC_*` variables.

Costs are as known on 2026-12-24. Check the provider's page when you create the account.

## Already created

| Account | Created | What exists |
|---|---|---|
| Expo (EAS) | 2026-12-22 | Project `@mridulhossain/subsnap`, Android dev build, EAS-held Android keystore |
| Supabase | 2026-12-22 | Org "SubSnap", project `subsnap-staging` (Canada Central, Free plan) |
| Google Cloud | 2026-12-22 | Project `subsnap-518522`, consent screen in Testing mode, dev OAuth clients (ADR-015) |

## To create later

| Account | Cost | Needed for | Needed by |
|---|---|---|---|
| Google Play Console | US$25 once | Internal testing, store listing, in-app products, release | Sprint 7 (sandbox purchase); Sprint 8 (submission) |
| RevenueCat | Free to start | In-app purchases and entitlements (ADR-006) | Sprint 7 |
| Sentry | Free tier | Crash reports; a fixed tag when a sign-in call throws (S1-7 review) | Before the first outside testers; Sprint 9 crash-free target |
| PostHog | Free tier | Opt-in product analytics, KPI dashboard | Sprint 9 (earlier if Sprint 4 measures time to the waste number) |
| Email sending service (SMTP) for Supabase Auth | Provider not chosen | Sign-in code emails to real users | Before inviting any tester |
| Supabase production project | Free or paid: owner decides | The live backend (ADR-008: Canada region) | Sprint 8 |
| Apple Developer Program | US$99 a year | iPhone builds, TestFlight, Sign in with Apple, App Store | Not planned: the owner is not buying it (2026-12-22) |

## What each one needs first

- **Google Play Console**
  - Decide the final package name first (placeholder `com.subsnap.app` in `app.config.ts`). It can't change after the
    first upload.
  - New personal developer accounts must run a closed test with a minimum number of testers for a set time before
    they get production access. Check Google's current rule when you create the account and leave time for it in
    the launch plan.
  - The store needs a privacy policy URL, a web page for deleting an account, a support email and the Data safety
    form.
  - For EAS Submit, Google gives a service account key. It goes into EAS only.
- **RevenueCat:** needs the Play Console app and its in-app products first. The webhook secret goes into Supabase
  secrets for `POST /revenuecat-webhook`. The app uses only the public SDK key.
- **Sentry:** the DSN can ship in the app. The auth token for source map uploads is a secret and goes into EAS.
  Never send personal data (emails, amounts tied to service names).
- **PostHog:** opt-in only (ADR-013). Pick its data region with the Law 25 privacy assessment (ADR-008) in mind.
- **SMTP:** the built-in Supabase mailer only sends to members of the Supabase organization and is rate limited.
  Set the service up in each Supabase project's Auth settings. Both email templates must keep sending the code.
- **Supabase production:** same region as staging. The Free plan can pause idle projects: decide Free or paid
  before launch. Apply migrations with `npx supabase db push --remote`, and keep "Confirm email" on.
- **Google Cloud at release:**
  - Make production OAuth clients for the final package name.
  - Google Play re-signs the app, so the Android client needs the SHA-1 of Play's app signing key, not only the EAS
    upload key.
  - Before the consent screen leaves Testing mode, revisit the skipped nonce check (ADR-015).
- **Expo:** add the preview and production build profiles' Google IDs. Once `expo-updates` is added, move them to
  EAS environment variables (see HANDOFF "Open before release").
