import { create } from 'zustand';

/** local: no account, data only on this device (PRD: local-only mode). signedIn: a Supabase session exists. */
export type AccountMode = 'local' | 'signedIn';

export type Account = { mode: AccountMode; email: string | null };

/** UI state for the account; startAuthSync (src/state/supabase.ts) keeps it in step with the stored session. */
export const useAccount = create<Account>(() => ({ mode: 'local', email: null }));
