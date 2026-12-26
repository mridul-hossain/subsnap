// Test double: backs the sync expo-sqlite API that drizzle and migrate() use with Node's built-in SQLite
// (node:sqlite, Node >= 22.13), so the tests run real SQL with no new dependency. Not a test file itself.
import type { SQLiteDatabase } from 'expo-sqlite';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

// shortcut: readers are guessed from the SQL text and raw rows come from Object.values, so duplicate column
// names (joins) would collapse; fine for the single-table queries here, upgrade if a test needs joins.
const READS = /^\s*(select|pragma|with)\b|\breturning\b/i;

export function openTestDb(): SQLiteDatabase {
  const raw = new DatabaseSync(':memory:');
  const prepareSync = (source: string) => {
    const stmt = raw.prepare(source);
    const executeSync = (params: SQLInputValue[] = []) => {
      if (READS.test(source)) {
        const rows = stmt.all(...params);
        return {
          changes: 0,
          lastInsertRowId: 0,
          getAllSync: () => rows,
          getFirstSync: () => rows[0] ?? null,
        };
      }
      const { changes, lastInsertRowid } = stmt.run(...params);
      return {
        changes: Number(changes),
        lastInsertRowId: Number(lastInsertRowid),
        getAllSync: () => [],
        getFirstSync: () => null,
      };
    };
    const executeForRawResultSync = (params?: SQLInputValue[]) => {
      const rows = executeSync(params).getAllSync().map(Object.values);
      return { getAllSync: () => rows };
    };
    return { executeSync, executeForRawResultSync };
  };
  const db = {
    execSync: (source: string) => raw.exec(source),
    getFirstSync: (source: string) => raw.prepare(source).get() ?? null,
    getAllSync: (source: string) => raw.prepare(source).all(),
    prepareSync,
    closeSync: () => raw.close(),
    // Same as expo-sqlite's withTransactionSync.
    withTransactionSync(task: () => void) {
      raw.exec('BEGIN');
      try {
        task();
        raw.exec('COMMIT');
      } catch (e) {
        try {
          raw.exec('ROLLBACK');
        } catch {
          // SQLite may already have rolled back; keep the original error.
        }
        throw e;
      }
    },
  };
  return db as unknown as SQLiteDatabase;
}

/** Inserts one row with raw SQL, so tests can try values the typed API would not allow. */
export const insertRow = (db: SQLiteDatabase, table: string, row: Record<string, unknown>) => {
  const cols = Object.keys(row);
  db.prepareSync(
    `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
  ).executeSync(Object.values(row) as (string | number | null)[]);
};
