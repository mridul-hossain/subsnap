import * as SecureStore from 'expo-secure-store';

// Some iOS releases reject Keychain values over ~2048 bytes and a Supabase session is larger, so values are split
// into chunks of whole code points (≤ 4 UTF-8 bytes each): 500 × 4 = 2000 bytes, never a split surrogate pair.
export const CHUNK_CODE_POINTS = 500;

const countKey = (key: string) => `${key}.n`;
const partKey = (key: string, i: number) => `${key}.${i}`;
const storedCount = async (key: string) =>
  Number((await SecureStore.getItemAsync(countKey(key))) ?? 0);

/** Supabase auth storage kept only in the Keychain / Keystore (architecture: tokens in expo-secure-store only). */
export const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    const count = await SecureStore.getItemAsync(countKey(key));
    if (count === null) return null;
    const parts = await Promise.all(
      Array.from({ length: Number(count) }, (_, i) => SecureStore.getItemAsync(partKey(key, i))),
    );
    return parts.includes(null) ? null : parts.join('');
  },

  async setItem(key: string, value: string): Promise<void> {
    const chars = Array.from(value);
    const parts: string[] = [];
    for (let i = 0; i < chars.length; i += CHUNK_CODE_POINTS) {
      parts.push(chars.slice(i, i + CHUNK_CODE_POINTS).join(''));
    }
    const old = await storedCount(key);
    for (const [i, part] of parts.entries()) await SecureStore.setItemAsync(partKey(key, i), part);
    await SecureStore.setItemAsync(countKey(key), String(parts.length));
    for (let i = parts.length; i < old; i++) await SecureStore.deleteItemAsync(partKey(key, i));
  },

  async removeItem(key: string): Promise<void> {
    const old = await storedCount(key);
    for (let i = 0; i < old; i++) await SecureStore.deleteItemAsync(partKey(key, i));
    await SecureStore.deleteItemAsync(countKey(key));
  },
};
