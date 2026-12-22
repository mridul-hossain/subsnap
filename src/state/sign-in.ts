import {
  isAuthApiError,
  isAuthRetryableFetchError,
  type SupabaseClient,
} from '@supabase/supabase-js';

import type { Database } from '@/types/db';

import { supabase } from './supabase';

/** Reason codes the sign-in UI translates (screens.settings.signIn.errors.*). */
export type SignInError = 'invalidEmail' | 'badCode' | 'rateLimited' | 'offline' | 'unknown';

export const isEmail = (email: string) => /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(email.trim());
export const isCode = (code: string) => /^\d{6}$/.test(code);

export function signInError(error: unknown): SignInError {
  if (isAuthRetryableFetchError(error)) return 'offline';
  if (!isAuthApiError(error)) return 'unknown';
  switch (error.code) {
    // GoTrue answers a wrong code and an expired code the same way.
    case 'otp_expired':
      return 'badCode';
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'rateLimited';
    case 'email_address_invalid':
    case 'validation_failed':
      return 'invalidEmail';
    default:
      return 'unknown';
  }
}

type Call = (client: SupabaseClient<Database>) => Promise<{ error: unknown }>;

/** Runs an auth call and returns a reason code, or null on success. Never throws. */
export async function run(call: Call): Promise<SignInError | null> {
  if (!supabase) return 'unknown';
  try {
    const { error } = await call(supabase);
    return error ? signInError(error) : null;
  } catch (error) {
    return signInError(error);
  }
}

/** Emails a 6-digit code; a new email address gets an account (SubSnap has no separate sign-up). */
export const requestCode = (email: string) =>
  run((c) => c.auth.signInWithOtp({ email: email.trim() }));

/** On success startAuthSync sees the new session and marks the account signed in. */
export const verifyCode = (email: string, token: string) =>
  run((c) => c.auth.verifyOtp({ email: email.trim(), token, type: 'email' }));

/** Ends the session on this device only and clears it from secure storage. */
export const signOut = () => run((c) => c.auth.signOut({ scope: 'local' }));

/** Deletes the account and all its server data (public.delete_account), then clears the local session. */
export const deleteAccount = () =>
  run(async (c) => {
    const { error } = await c.rpc('delete_account');
    if (error) return { error };
    // The account is gone either way: a failed local sign-out (e.g. offline) must not read as a failed deletion.
    await c.auth.signOut({ scope: 'local' }).catch(() => undefined);
    return { error: null };
  });
