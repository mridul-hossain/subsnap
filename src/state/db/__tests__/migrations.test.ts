// Core migrate behaviour, STRICT tables, strict JSON and newer-version refusal. CHECK edge cases live in
// migrations.checks.test.ts and migrations.checks-json.test.ts.
import type { SQLiteDatabase } from 'expo-sqlite';

import { MIGRATIONS, migrate } from '../migrations';
import { insertRow, openTestDb } from '../__fixtures__/node-sqlite';

const T = '2026-12-25T12:00:00.000Z';
const version = (db: SQLiteDatabase) =>
  db.getFirstSync<{ user_version: number }>('PRAGMA user_version')?.user_version;
// SQLite's messages for CHECK and NOT NULL failures, STRICT type errors, and JSON functions raising in a CHECK.
const REJECTED = /constraint failed|cannot store|malformed JSON/;

let db: SQLiteDatabase;
let n = 0;
beforeEach(() => {
  db = openTestDb();
  migrate(db);
});

const sub = (o: Record<string, unknown> = {}) => ({
  id: `sub-${++n}`,
  custom_name: 'Gym',
  amount_cents: 999,
  currency: 'CAD',
  cycle: 'monthly',
  billing_anchor: '2026-01-31',
  next_renewal: '2026-02-28',
  created_at: T,
  updated_at: T,
  ...o,
});

describe('migrate', () => {
  test('creates every table from empty and sets user_version', () => {
    expect(version(db)).toBe(MIGRATIONS.length);
    const tables = db.getAllSync<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
    );
    expect(tables.map((t) => t.name)).toEqual(
      expect.arrayContaining(['catalog_plans', 'catalog_services', 'subscriptions', 'sync_queue']),
    );
  });

  test('re-running is a no-op and keeps data', () => {
    insertRow(db, 'subscriptions', sub({ id: 'keep' }));
    migrate(db);
    expect(version(db)).toBe(MIGRATIONS.length);
    expect(db.getAllSync('SELECT id FROM subscriptions')).toEqual([{ id: 'keep' }]);
  });

  test('a failing migration rolls back with its version', () => {
    expect(() =>
      migrate(db, [...MIGRATIONS, 'CREATE TABLE extra (a INTEGER); SELECT * FROM missing;']),
    ).toThrow();
    expect(version(db)).toBe(MIGRATIONS.length);
    expect(db.getFirstSync("SELECT name FROM sqlite_master WHERE name = 'extra'")).toBeNull();
  });

  test('a failing first migration on an empty database leaves no tables and version 0', () => {
    const empty = openTestDb();
    expect(() => migrate(empty, [`${MIGRATIONS[0]}; SELECT * FROM missing;`])).toThrow();
    expect(version(empty)).toBe(0);
    expect(empty.getAllSync("SELECT name FROM sqlite_master WHERE type = 'table'")).toEqual([]);
  });

  test('each migration commits on its own: a later failure keeps the earlier ones', () => {
    const empty = openTestDb();
    expect(() => migrate(empty, [...MIGRATIONS, 'SELECT * FROM missing;'])).toThrow();
    expect(version(empty)).toBe(MIGRATIONS.length);
    expect(
      empty.getFirstSync("SELECT name FROM sqlite_master WHERE name = 'subscriptions'"),
    ).toEqual({ name: 'subscriptions' });
  });

  test('an appended migration runs alone on an existing database and keeps its data', () => {
    insertRow(db, 'subscriptions', sub({ id: 'keep' }));
    migrate(db, [...MIGRATIONS, 'ALTER TABLE subscriptions ADD COLUMN note TEXT;']);
    expect(version(db)).toBe(MIGRATIONS.length + 1);
    expect(db.getAllSync('SELECT id, note FROM subscriptions')).toEqual([
      { id: 'keep', note: null },
    ]);
  });

  test('treats a missing user_version row as version 0', () => {
    const execSync = jest.fn();
    const stub = {
      getFirstSync: () => null,
      withTransactionSync: (task: () => void) => task(),
      execSync,
    } as unknown as SQLiteDatabase;
    migrate(stub, ['SELECT 1;']);
    expect(execSync.mock.calls).toEqual([['SELECT 1;'], ['PRAGMA user_version = 1']]);
  });
});

describe('a database left by a newer app version', () => {
  test('throws before any write, with no row values in the message', () => {
    insertRow(
      db,
      'subscriptions',
      sub({ id: 'keep', custom_name: 'Private Gym', amount_cents: 4242 }),
    );
    db.execSync(`PRAGMA user_version = ${MIGRATIONS.length + 5}`);
    let message = '';
    try {
      migrate(db);
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toMatch(/newer app version/);
    expect(message).not.toMatch(/Private Gym|4242|keep|CREATE|subscriptions/);
    expect(version(db)).toBe(MIGRATIONS.length + 5);
    expect(db.getAllSync('SELECT id, custom_name FROM subscriptions')).toEqual([
      { id: 'keep', custom_name: 'Private Gym' },
    ]);
  });

  test('opens no transaction and runs no SQL', () => {
    const execSync = jest.fn();
    const withTransactionSync = jest.fn();
    const stub = {
      getFirstSync: () => ({ user_version: 2 }),
      withTransactionSync,
      execSync,
    } as unknown as SQLiteDatabase;
    expect(() => migrate(stub, ['SELECT 1;'])).toThrow(/version 2.*knows 1/);
    expect(withTransactionSync).not.toHaveBeenCalled();
    expect(execSync).not.toHaveBeenCalled();
  });
});

// Fractional cents pass the BETWEEN check: only STRICT rejects them, so losing STRICT must fail a test.
test('every table is STRICT', () => {
  const rows = db.getAllSync<{ name: string; strict: number }>(
    "SELECT name, strict FROM pragma_table_list WHERE schema = 'main' AND name NOT LIKE 'sqlite_%' ORDER BY name",
  );
  expect(rows).toEqual(
    ['catalog_plans', 'catalog_services', 'subscriptions', 'sync_queue'].map((name) => ({
      name,
      strict: 1,
    })),
  );
  expect(() => insertRow(db, 'subscriptions', sub({ amount_cents: 9.99 }))).toThrow(/cannot store/);
});

// Regression: json_type() accepts JSON5 (SQLite >= 3.42), so these passed the CHECK but JSON.parse (drizzle json
// mode) throws when the row is read back.
test.each(['[3,]', '[0x10]', '[3,/*c*/7]', '[+3]'])(
  'reminder_days rejects the JSON5 %s',
  (reminder_days) => {
    expect(() => JSON.parse(reminder_days)).toThrow();
    expect(() => insertRow(db, 'subscriptions', sub({ reminder_days }))).toThrow(REJECTED);
  },
);
