# Data inventory

The privacy policy, store labels and Law 25 impact assessment are written from this table. Update it in the same PR as
any change that collects, stores or shares data.

On-device data (SQLite, kv-store, SecureStore) is excluded from the operating system's cloud backup
(`android.allowBackup: false`) and from device-to-device transfer to a new phone (the `expo-secure-store` plugin's
`dataExtractionRules`; for apps targeting Android 12+, turning backup off does not stop that transfer). Without an account,
a new or reset phone starts empty. With an account, sync to Supabase is the backup. iOS: not set up yet (no Apple
Developer account). Before an iOS release: exclude the database from iCloud backup or state that it is included, and
store SecureStore items with `keychainAccessible: WHEN_UNLOCKED_THIS_DEVICE_ONLY` so tokens don't move to a new
iPhone.

| Data item | Purpose | Stored where | Processor | Retention |
|---|---|---|---|---|
| Email | Sign-in (email code) | Supabase Auth | Supabase | Until account deletion (≤30 days after) |
| Apple / Google identity | Sign-in | Supabase Auth | Supabase, Apple, Google | Until deletion; Apple token revoked |
| Profile (locale, currency, timezone, opt-ins) | App settings | SQLite + Supabase | Supabase | Until deletion |
| Subscriptions (service, plan, price, cycle, dates, needs, essential) | Core tracking and suggestions | SQLite + Supabase | Supabase | Until deletion |
| Check-ins (frequency, value) | Usage estimate | SQLite + Supabase | Supabase | Until deletion |
| Recommendation status | Follow the user across devices | SQLite + Supabase | Supabase | Until deletion |
| Android app usage (usage_daily) | Usage estimate (opt-in) | Device SQLite only | — (never leaves device) | 60 days rolling |
| Push token | Reminder fallback | Supabase | Supabase, Expo Push, APNs/FCM | Until deletion or token change |
| Entitlement (tier, expiry) | Paywall | Supabase | RevenueCat | Until deletion |
| Crash reports (scrubbed) | Stability | Sentry | Sentry | Sentry default retention |
| Product analytics (opt-in; no service names tied to amounts) | Funnel, engine quality | PostHog | PostHog | PostHog default retention |
| Audit log (deletion/export events) | Repudiation control | Supabase | Supabase | 1 year (lawyer to confirm); pseudonymous user id kept after deletion as proof of erasure; purge job to be scheduled with pg_cron |

Status: draft from the blueprint (2026-12-19). Lawyer review before launch.
