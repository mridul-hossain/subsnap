import type { SQLiteDatabase } from 'expo-sqlite';

import { MIGRATIONS, migrate } from '../migrations';
import { insertRow, openTestDb } from '../__fixtures__/node-sqlite';

const T = '2026-12-25T12:00:00.000Z';
const version = (db: SQLiteDatabase) =>
  db.getFirstSync<{ user_version: number }>('PRAGMA user_version')?.user_version;

let db: SQLiteDatabase;
let n = 0;
beforeEach(() => {
  db = openTestDb();
  db.execSync('PRAGMA foreign_keys = ON');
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
const service = (o: Record<string, unknown> = {}) => ({
  id: `svc-${++n}`,
  name: 'Service',
  category: 'video',
  usage_measurable: 'partial',
  regions: '["CA","US"]',
  fetched_at: T,
  ...o,
});
const plan = (o: Record<string, unknown> = {}) => ({
  id: `plan-${++n}`,
  service_id: 'svc',
  name: 'Basic',
  region: 'CA',
  currency: 'CAD',
  amount_cents: 999,
  cycle: 'monthly',
  tier_rank: 1,
  last_verified_at: '2026-12-01',
  fetched_at: T,
  ...o,
});
const queued = (o: Record<string, unknown> = {}) => ({
  entity: 'subscriptions',
  row_id: 'a',
  op: 'upsert',
  queued_at: T,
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
});

describe('CHECK constraints accept valid edge values', () => {
  test.each<[string, Record<string, unknown>]>([
    ['price 0', { amount_cents: 0 }],
    ['price max int', { amount_cents: 2147483647 }],
    ['USD', { currency: 'USD' }],
    ['custom 1 day', { cycle: 'custom', cycle_days: 1 }],
    ['custom 3660 days', { cycle: 'custom', cycle_days: 3660 }],
    ['no reminders', { reminder_days: '[]' }],
    ['10 reminders at the bounds', { reminder_days: '[0,1,2,3,4,5,6,7,8,365]' }],
    ['anchor on renewal', { billing_anchor: '2026-02-28' }],
    ['catalog service and plan', { service_id: 'svc', plan_id: 'plan', custom_name: null }],
  ])('%s', (_, o) => {
    expect(() => insertRow(db, 'subscriptions', sub(o))).not.toThrow();
  });

  test('catalog rows and queue rows', () => {
    insertRow(db, 'catalog_services', service({ id: 'svc' }));
    expect(() =>
      insertRow(db, 'catalog_plans', plan({ amount_cents: 0, currency: 'USD', region: 'US' })),
    ).not.toThrow();
    expect(() => insertRow(db, 'sync_queue', queued({ op: 'delete' }))).not.toThrow();
  });
});

describe('CHECK constraints reject bad rows', () => {
  test.each<[string, Record<string, unknown>]>([
    ['currency EUR', { currency: 'EUR' }],
    ['currency lower case', { currency: 'cad' }],
    ['negative price', { amount_cents: -1 }],
    ['price above int', { amount_cents: 2147483648 }],
    ['fractional price', { amount_cents: 9.99 }],
    ['text price', { amount_cents: 'free' }],
    ['unknown cycle', { cycle: 'daily' }],
    ['custom without days', { cycle: 'custom' }],
    ['custom 0 days', { cycle: 'custom', cycle_days: 0 }],
    ['custom 3661 days', { cycle: 'custom', cycle_days: 3661 }],
    ['fractional cycle days', { cycle: 'custom', cycle_days: 1.5 }],
    ['reminder -1', { reminder_days: '[-1]' }],
    ['reminder 366', { reminder_days: '[3,366]' }],
    ['fractional reminder', { reminder_days: '[1.5]' }],
    ['text reminder', { reminder_days: '["3"]' }],
    ['null reminder', { reminder_days: '[null]' }],
    ['11 reminders', { reminder_days: '[0,1,2,3,4,5,6,7,8,9,10]' }],
    ['reminders not an array', { reminder_days: '{"a":3}' }],
    ['reminders not JSON', { reminder_days: '3,7' }],
    ['reminders null', { reminder_days: null }],
    ['anchor after renewal', { billing_anchor: '2026-03-01' }],
    ['impossible anchor date', { billing_anchor: '2026-02-30', next_renewal: '2026-03-31' }],
    ['renewal not YYYY-MM-DD', { next_renewal: '2026-2-28' }],
    ['renewal missing', { next_renewal: null }],
    ['trial end not a date', { trial_ends: 'soon' }],
    ['no service and no name', { custom_name: null }],
    ['empty name', { custom_name: '' }],
    ['plan without service', { plan_id: 'plan' }],
    ['unknown status', { status: 'gone' }],
    ['unknown usage status', { usage_status: 'often' }],
    ['value rating 6', { value_rating: 6 }],
    ['is_trial 2', { is_trial: 2 }],
    ['essential 2', { essential: 2 }],
    ['unknown included_via', { included_via: 'friend' }],
    ['source bank', { source: 'bank' }],
    ['needs not JSON', { needs: '{' }],
  ])('subscription: %s', (_, o) => {
    expect(() => insertRow(db, 'subscriptions', sub(o))).toThrow();
  });

  test.each<[string, Record<string, unknown>]>([
    ['unknown service', { service_id: 'nope' }],
    ['currency EUR', { currency: 'EUR' }],
    ['negative price', { amount_cents: -1 }],
    ['price above int', { amount_cents: 2147483648 }],
    ['weekly cycle', { cycle: 'weekly' }],
    ['region MX', { region: 'MX' }],
    ['verified date not a date', { last_verified_at: '2026-12' }],
  ])('catalog plan: %s', (_, o) => {
    insertRow(db, 'catalog_services', service({ id: 'svc' }));
    expect(() => insertRow(db, 'catalog_plans', plan(o))).toThrow();
  });

  test.each<[string, Record<string, unknown>]>([
    ['unknown op', { op: 'merge' }],
    ['unknown entity', { entity: 'usage_daily' }],
  ])('sync queue: %s', (_, o) => {
    expect(() => insertRow(db, 'sync_queue', queued(o))).toThrow();
  });
});
