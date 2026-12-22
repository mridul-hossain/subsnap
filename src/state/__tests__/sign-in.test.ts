import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js';

import { deleteAccount, isCode, isEmail, signInError } from '../sign-in';

const mockClient = {
  rpc: jest.fn(),
  auth: { signOut: jest.fn(async () => ({ error: null })) },
};
// Getter: the factory runs during the hoisted import, before mockClient is initialized.
jest.mock('../supabase', () => ({
  get supabase() {
    return mockClient;
  },
}));

it('deletes the account on the server, then clears the local session', async () => {
  mockClient.rpc.mockResolvedValueOnce({ error: null });
  expect(await deleteAccount()).toBeNull();
  expect(mockClient.rpc).toHaveBeenCalledWith('delete_account');
  expect(mockClient.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
});

it('reports success once the server deleted the account, even if the local sign-out fails', async () => {
  mockClient.rpc.mockResolvedValueOnce({ error: null });
  mockClient.auth.signOut.mockRejectedValueOnce(new Error('offline'));
  expect(await deleteAccount()).toBeNull();
});

it('keeps the session when the server refuses the deletion', async () => {
  mockClient.auth.signOut.mockClear();
  mockClient.rpc.mockResolvedValueOnce({ error: { message: 'boom' } });
  expect(await deleteAccount()).toBe('unknown');
  expect(mockClient.auth.signOut).not.toHaveBeenCalled();
});

it('accepts a plausible email and rejects the rest', () => {
  expect(isEmail(' a.b@example.ca ')).toBe(true);
  for (const bad of ['', 'a', 'a@b', 'a b@c.ca', '@c.ca', 'a@.ca'])
    expect(isEmail(bad)).toBe(false);
});

it('accepts exactly six digits as a code', () => {
  expect(isCode('012345')).toBe(true);
  for (const bad of ['', '12345', '1234567', '12a456', '12 456']) expect(isCode(bad)).toBe(false);
});

it('maps Supabase errors to reason codes the UI can translate', () => {
  const api = (code: string, status = 400) => new AuthApiError('x', status, code);
  expect(signInError(api('otp_expired', 403))).toBe('badCode');
  expect(signInError(api('over_email_send_rate_limit', 429))).toBe('rateLimited');
  expect(signInError(api('over_request_rate_limit', 429))).toBe('rateLimited');
  expect(signInError(api('email_address_invalid'))).toBe('invalidEmail');
  expect(signInError(new AuthRetryableFetchError('Failed to fetch', 0))).toBe('offline');
  expect(signInError(api('unexpected_failure', 500))).toBe('unknown');
  expect(signInError(new Error('boom'))).toBe('unknown');
});
