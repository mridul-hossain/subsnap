import { CHUNK_CODE_POINTS, secureStorage } from '../secure-storage';

// In-memory Keychain / Keystore the test can inspect.
const mockStore = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (k: string) => mockStore.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void mockStore.set(k, v),
  deleteItemAsync: async (k: string) => void mockStore.delete(k),
}));

// Worst case UTF-8 is 4 bytes per code point; every stored value must stay under the ~2048-byte iOS limit.
const maxStoredBytes = () =>
  Math.max(...[...mockStore.values()].map((v) => Buffer.byteLength(v, 'utf8')));

beforeEach(() => mockStore.clear());

it('round-trips a large session with non-ASCII text in chunks under the Keychain size limit', async () => {
  const session = JSON.stringify({ token: 'x'.repeat(3000), name: 'Hélène 🎧'.repeat(300) });
  await secureStorage.setItem('auth', session);
  expect(await secureStorage.getItem('auth')).toBe(session);
  expect(mockStore.size).toBeGreaterThan(2);
  expect(maxStoredBytes()).toBeLessThanOrEqual(CHUNK_CODE_POINTS * 4);
  expect(CHUNK_CODE_POINTS * 4).toBeLessThan(2048);
});

it('drops leftover chunks when a value shrinks, and removes everything on sign-out', async () => {
  await secureStorage.setItem('auth', 'a'.repeat(CHUNK_CODE_POINTS * 3));
  await secureStorage.setItem('auth', 'short');
  expect(await secureStorage.getItem('auth')).toBe('short');
  expect(mockStore.size).toBe(2); // one chunk + its count

  await secureStorage.removeItem('auth');
  expect(mockStore.size).toBe(0);
  expect(await secureStorage.getItem('auth')).toBeNull();
});

it('returns null when nothing is stored or a chunk is missing', async () => {
  expect(await secureStorage.getItem('auth')).toBeNull();
  await secureStorage.setItem('auth', 'b'.repeat(CHUNK_CODE_POINTS * 2));
  mockStore.delete('auth.1');
  expect(await secureStorage.getItem('auth')).toBeNull();
});
