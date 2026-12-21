import { focusManager, QueryClient } from '@tanstack/react-query';
import { AppState } from 'react-native';

/** Server-state cache for the whole app (TanStack Query). Screens read Supabase data through it. */
export const queryClient = new QueryClient();

/** React Native has no window focus: treat "app in the foreground" as focus, so stale queries refetch on return. */
export const listenToAppState = (handleFocus: (focused: boolean) => void) => {
  const sub = AppState.addEventListener('change', (status) => handleFocus(status === 'active'));
  return () => sub.remove();
};

focusManager.setEventListener(listenToAppState);
