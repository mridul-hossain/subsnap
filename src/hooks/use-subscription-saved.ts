import { create } from 'zustand';

/** What the last save since the app started did. Kept in memory, so a link cannot set it. */
export const useSubscriptionSaved = create<'added' | 'changed' | null>()(() => null);
