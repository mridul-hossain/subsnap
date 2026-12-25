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

/** Opens and migrates the database on first use; call it at app start. */
export const getLocalDb = (): LocalDb => (db ??= initLocalDb(openDatabaseSync('subsnap.db')));
