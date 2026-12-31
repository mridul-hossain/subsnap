import { create } from 'zustand';

/** True once a subscription was saved since the app started. Kept in memory, so a link cannot set it. */
export const useSubscriptionAdded = create<boolean>()(() => false);
