import { createClient, type Session } from '@supabase/supabase-js';
import { AppState } from 'react-native';

import type { Database } from '@/types/db';

import { useAccount, type Account } from './account';
import { secureStorage } from './secure-storage';

// Public by design (RLS protects the data): project URL and publishable key, never the secret/service-role key.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** null until a Supabase project is configured; the app then stays local-only. */
export const supabase =
  url && key
    ? createClient<Database>(url, key, {
        auth: {
          storage: secureStorage,
          storageKey: 'subsnap-auth',
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
      })
    : null;

export const accountFromSession = (session: Session | null): Account =>
  session
    ? { mode: 'signedIn', email: session.user.email ?? null }
    : { mode: 'local', email: null };

/** Mirrors the stored session into the account store; refreshes tokens only while the app is in the foreground. */
export function startAuthSync(): () => void {
  const client = supabase;
  if (!client) return () => {};
  const { data } = client.auth.onAuthStateChange((_event, session) =>
    useAccount.setState(accountFromSession(session)),
  );
  const sub = AppState.addEventListener('change', (state) =>
    state === 'active' ? client.auth.startAutoRefresh() : client.auth.stopAutoRefresh(),
  );
  return () => {
    data.subscription.unsubscribe();
    sub.remove();
  };
}
