# ADR-015: Native Apple and Google sign-in with ID tokens

- Status: Accepted
- Date: 2026-12-21

## Context
S1-7 adds "Continue with Apple" (iOS) and "Continue with Google" next to the email code. Both should create the
account on first sign-in, like email, and keep the session in secure storage. Supabase verifies a provider's ID
token with `auth.signInWithIdToken`, so no browser redirect is needed. App Store Review requires Sign in with Apple
whenever another social sign-in is offered, using Apple's own button.

## Decision
1. **Apple:** `expo-apple-authentication` (Expo module, `~58.0.3` for SDK 58) with the official
   `AppleAuthenticationButton`, shown only when `isAvailableAsync()` is true. A random nonce (`expo-crypto`
   `randomUUID`) is sent to Apple as its SHA-256 digest and to Supabase raw. Only the email scope is requested;
   Apple sends name and email only once, so nothing depends on them.
2. **Google:** `@react-native-google-signin/google-signin` (free "Original" API, v17), the library Supabase's
   React Native guide names. Its peer range is `expo >=52`, it is an Expo module (`expo-module.config.json`) and
   `expo-doctor` passes on SDK 58. The iOS config plugin (URL scheme = reversed iOS client ID) is added only when
   `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` is set; the button is hidden until the client IDs exist.
3. **Google nonce:** the free API takes no nonce (only the paid one does), and Google's iOS SDK puts its own nonce in
   the token, so the Google provider runs with `skip_nonce_check`. Supabase still checks the token's signature,
   issuer, audience (our client IDs) and expiry. Apple keeps the nonce check. **Accepted risk:** a stolen Google ID
   token could be replayed until it expires (about an hour). ID tokens are never logged or stored by the app.
4. **No passwords:** a trigger on `auth.users` clears every password (migration `no_password_signups`). Otherwise
   anyone could call the public sign-up API with a victim's email and a password, and that password would survive
   the victim's later code or Google sign-in (account pre-hijacking). Clearing, not rejecting, because Supabase gives
   email-code users a random password internally. Email confirmation is also on, so a password sign-up gets no
   session (and no refresh token) until the emailed code is verified; both templates send the same code email.
   Hosted projects must keep "Confirm email" on.
5. **Google SDK session:** signed out right after the ID token is read, so sign-out and deletion need no Google call
   and the next person always sees the account chooser.

## Alternatives
- **Expo-only Google flow (`expo-auth-session`).** Expo no longer documents a Google provider for it; Expo's Google
  guide lists only the two native libraries below. A browser flow is also slower than the native account picker.
- **`react-native-nitro-google-signin`** (MIT, uses Android Credential Manager, takes a nonce). Its compatibility
  table stops at React Native 0.87 (we run 0.88) and it adds `react-native-nitro-modules`.
- **Paid Universal Sign In** of the chosen library (Credential Manager, nonce on all platforms). Costs a licence;
  worth it if the legacy Android SDK is withdrawn.

## Consequences
- Needs a dev-client rebuild (new native code) and, before testing, the owner's Apple Developer and Google Cloud
  setup (S0-11): Apple Services ID and key, Google Web + iOS + Android OAuth clients, Supabase provider settings.
- Android uses Google's deprecated legacy sign-in SDK; Google may remove it from Play Services.
- Apple token revocation on account deletion is not built yet (needs the Apple secret server-side).

## Status/setup
Google Cloud project `subsnap-518522` (S0-11) has three OAuth clients, all public IDs:
- **Web** `841752559686-59ijovm53002gst0u2mise1lkio9n4t1.apps.googleusercontent.com`: the app's `webClientId` and
  the token audience Supabase checks.
- **iOS** `841752559686-o3pvvfi18bc4iugtjfur59amlfvlg611.apps.googleusercontent.com`, bundle `com.subsnap.app.dev`.
- **Android**, package `com.subsnap.app.dev`, SHA-1 of the EAS-managed dev keystore (no ID in app code).

Staging Supabase accepts the Web and iOS IDs with `skip_nonce_check` on. The Web client secret is not stored in the
repo or in Supabase: the ID-token flow does not need it. The IDs are set for the .dev app only (EAS development profile, or `.env.local` for Metro);
preview and production need their own clients once the production package/bundle ID is final (see CONTRIBUTING.md).

## Revisit trigger
Google withdraws the legacy Android SDK, nitro supports our React Native version, or we buy Universal Sign In
(then turn the Google nonce check back on).
