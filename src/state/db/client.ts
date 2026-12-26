// The on-device database (source of truth). Opens without network or an account (local-only mode).
import { drizzle, type ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';

import { migrate } from './migrations';

export type LocalDb = ExpoSQLiteDatabase;

export function initLocalDb(expo: SQLiteDatabase): LocalDb {
  expo.execSync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  migrate(expo);
  return drizzle(expo);
}

let db: LocalDb | undefined;

function openLocalDb(): LocalDb {
  const expo = openDatabaseSync('subsnap.db');
  try {
    return initLocalDb(expo);
  } catch (e) {
    expo.closeSync(); // a failed open (e.g. a newer-version database) must not leak a connection per retry
    throw e;
  }
}

/** Opens and migrates the database on first use; call it at app start. A failed open is retried next call. */
export const getLocalDb = (): LocalDb => (db ??= openLocalDb());
