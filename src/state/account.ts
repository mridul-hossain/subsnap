import { create } from 'zustand';

/** local: no account, data only on this device (PRD: local-only mode). signedIn arrives with S1-6. */
export type AccountMode = 'local' | 'signedIn';

/** UI state for the account mode. Sign-in (S1-6) sets it from the Supabase session via useAccount.setState. */
export const useAccount = create<{ mode: AccountMode }>(() => ({ mode: 'local' }));
