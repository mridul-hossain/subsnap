// In-memory stand-in for the native SQLite key-value store in Jest (no native module there).
const data = new Map<string, string>();

export const Storage = {
  getItemSync: (key: string) => data.get(key) ?? null,
  setItemSync: (key: string, value: string) => void data.set(key, value),
  removeItemSync: (key: string) => data.delete(key),
};

export default Storage;
