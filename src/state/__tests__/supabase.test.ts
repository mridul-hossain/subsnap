import type { Session } from '@supabase/supabase-js';

import { accountFromSession, startAuthSync, supabase } from '../supabase';

it('maps a session to signed-in with the email, and no session to local-only', () => {
  const session = { user: { email: 'a@example.test' } } as Session;
  expect(accountFromSession(session)).toEqual({ mode: 'signedIn', email: 'a@example.test' });
  expect(accountFromSession(null)).toEqual({ mode: 'local', email: null });
});

it('stays local-only when the Supabase project is not configured', () => {
  expect(supabase).toBeNull();
  expect(() => startAuthSync()()).not.toThrow();
});
