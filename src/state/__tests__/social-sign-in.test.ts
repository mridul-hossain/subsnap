import * as Apple from 'expo-apple-authentication';
import { GoogleSignin } from '@react-native-google-signin/google-signin';

import { makeNonce, signInWithApple, signInWithGoogle } from '../social-sign-in';

const mockClient = {
  auth: { signInWithIdToken: jest.fn(async (_: unknown) => ({ error: null as unknown })) },
};
// Getter: the factory runs during the hoisted import, before mockClient is initialized.
jest.mock('../supabase', () => ({
  get supabase() {
    return mockClient;
  },
}));
jest.mock('expo-apple-authentication', () => ({
  signInAsync: jest.fn(),
  AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
}));
jest.mock('expo-crypto', () => ({
  ...jest.requireActual('expo-crypto'),
  randomUUID: () => 'raw-nonce',
  digestStringAsync: jest.fn(async (_algorithm: string, data: string) => `sha256(${data})`),
}));
jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn(async () => true),
    signIn: jest.fn(),
    signOut: jest.fn(async () => null),
  },
}));

beforeEach(() => jest.clearAllMocks());

it('hashes the raw nonce with SHA-256', async () => {
  const { digestStringAsync } = jest.requireMock('expo-crypto');
  expect(await makeNonce()).toEqual({ raw: 'raw-nonce', hashed: 'sha256(raw-nonce)' });
  expect(digestStringAsync).toHaveBeenCalledWith('SHA-256', 'raw-nonce');
});

it('sends the hashed nonce to Apple and the raw nonce to Supabase', async () => {
  jest.mocked(Apple.signInAsync).mockResolvedValueOnce({ identityToken: 'apple.jwt' } as never);
  expect(await signInWithApple()).toBeNull();
  expect(Apple.signInAsync).toHaveBeenCalledWith({
    nonce: 'sha256(raw-nonce)',
    requestedScopes: [Apple.AppleAuthenticationScope.EMAIL],
  });
  expect(mockClient.auth.signInWithIdToken).toHaveBeenCalledWith({
    provider: 'apple',
    token: 'apple.jwt',
    nonce: 'raw-nonce',
  });
});

it('treats a cancelled Apple sheet as no error and calls nothing else', async () => {
  jest
    .mocked(Apple.signInAsync)
    .mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'ERR_REQUEST_CANCELED' }));
  expect(await signInWithApple()).toBeNull();
  expect(mockClient.auth.signInWithIdToken).not.toHaveBeenCalled();
});

it('reports other Apple failures and a missing token as unknown', async () => {
  jest.mocked(Apple.signInAsync).mockRejectedValueOnce(new Error('boom'));
  expect(await signInWithApple()).toBe('unknown');
  jest.mocked(Apple.signInAsync).mockResolvedValueOnce({ identityToken: null } as never);
  expect(await signInWithApple()).toBe('unknown');
  expect(mockClient.auth.signInWithIdToken).not.toHaveBeenCalled();
});

it('signs in to Supabase with the Google ID token', async () => {
  jest
    .mocked(GoogleSignin.signIn)
    .mockResolvedValueOnce({ type: 'success', data: { idToken: 'google.jwt' } } as never);
  expect(await signInWithGoogle()).toBeNull();
  expect(GoogleSignin.configure).toHaveBeenCalled();
  expect(mockClient.auth.signInWithIdToken).toHaveBeenCalledWith({
    provider: 'google',
    token: 'google.jwt',
  });
  // The SDK keeps no Google session once we have the token.
  expect(GoogleSignin.signOut).toHaveBeenCalledTimes(1);
});

it('still signs in when clearing the Google SDK session fails', async () => {
  jest
    .mocked(GoogleSignin.signIn)
    .mockResolvedValueOnce({ type: 'success', data: { idToken: 'google.jwt' } } as never);
  jest.mocked(GoogleSignin.signOut).mockRejectedValueOnce(new Error('offline'));
  expect(await signInWithGoogle()).toBeNull();
  expect(mockClient.auth.signInWithIdToken).toHaveBeenCalledTimes(1);
});

it('treats a cancelled Google sheet as no error', async () => {
  jest
    .mocked(GoogleSignin.signIn)
    .mockResolvedValueOnce({ type: 'cancelled', data: null } as never);
  expect(await signInWithGoogle()).toBeNull();
  expect(mockClient.auth.signInWithIdToken).not.toHaveBeenCalled();
});

it('reports Google and Supabase failures as reason codes', async () => {
  jest.mocked(GoogleSignin.hasPlayServices).mockRejectedValueOnce(new Error('no play services'));
  expect(await signInWithGoogle()).toBe('unknown');
  jest
    .mocked(GoogleSignin.signIn)
    .mockResolvedValueOnce({ type: 'success', data: { idToken: 'google.jwt' } } as never);
  mockClient.auth.signInWithIdToken.mockResolvedValueOnce({ error: new Error('bad token') });
  expect(await signInWithGoogle()).toBe('unknown');
});
