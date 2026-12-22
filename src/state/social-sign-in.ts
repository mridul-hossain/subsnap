import { GoogleSignin } from '@react-native-google-signin/google-signin';
import * as Apple from 'expo-apple-authentication';
import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from 'expo-crypto';
import { Platform } from 'react-native';

import { run } from './sign-in';

// Public OAuth client IDs (not secrets), set for the .dev app only (eas.json development profile, CONTRIBUTING.md).
// TODO(owner): preview/production need their own clients once the production package/bundle ID is final.
const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;

/** Google sign-in is shown only when its client IDs are set (iOS also needs its own client). */
export const googleConfigured =
  Platform.OS !== 'web' && Boolean(webClientId) && (Platform.OS !== 'ios' || Boolean(iosClientId));

/** Raw nonce for Supabase and its SHA-256 hex digest for the provider; Supabase hashes the raw one to compare. */
export async function makeNonce() {
  const raw = randomUUID(); // cryptographically secure, 122 random bits
  return { raw, hashed: await digestStringAsync(CryptoDigestAlgorithm.SHA256, raw) };
}

const noError = { error: null };
const missingToken = { error: new Error('no identity token') };

/** Sign in with Apple (iOS). Apple sends the name and email only the first time, so we rely on neither. */
export const signInWithApple = () =>
  run(async (c) => {
    const nonce = await makeNonce();
    let token: string | null;
    try {
      ({ identityToken: token } = await Apple.signInAsync({
        nonce: nonce.hashed,
        requestedScopes: [Apple.AppleAuthenticationScope.EMAIL],
      }));
    } catch (error) {
      // The user closed the sheet: not an error, show nothing.
      if ((error as { code?: string }).code === 'ERR_REQUEST_CANCELED') return noError;
      throw error;
    }
    if (!token) return missingToken;
    return c.auth.signInWithIdToken({ provider: 'apple', token, nonce: nonce.raw });
  });

/** Sign in with Google. The free library takes no nonce (see ADR-015). */
export const signInWithGoogle = () =>
  run(async (c) => {
    GoogleSignin.configure({ webClientId, iosClientId });
    await GoogleSignin.hasPlayServices();
    const response = await GoogleSignin.signIn();
    if (response.type !== 'success') return noError; // cancelled
    const token = response.data.idToken;
    // Keep no Google session in the SDK: sign-out then needs nothing extra, and the next person sees the account chooser.
    await GoogleSignin.signOut().catch(() => undefined);
    if (!token) return missingToken;
    return c.auth.signInWithIdToken({ provider: 'google', token });
  });
