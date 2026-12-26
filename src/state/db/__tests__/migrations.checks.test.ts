// CHECK edge cases for the V1 tables: valid boundary values pass, bad rows fail. JSON5 and catalog JSON cases live
// in migrations.checks-json.test.ts.
import type { SQLiteDatabase } from 'expo-sqlite';

import { migrate } from '../migrations';
import { insertRow, openTestDb } from '../__fixtures__/node-sqlite';

const T = '2026-12-25T12:00:00.000Z';
// SQLite's messages for CHECK, NOT NULL and FOREIGN KEY failures, STRICT type errors, and the JSON functions
// inside a CHECK raising on text that is not JSON.
const REJECTED = /constraint failed|cannot store|malformed JSON/;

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
    ['name 1 char', { custom_name: 'X' }],
    ['name 200 chars (accents count once)', { custom_name: 'é'.repeat(200) }],
    ['cycle weekly', { cycle: 'weekly' }],
    ['cycle quarterly', { cycle: 'quarterly' }],
    ['cycle yearly', { cycle: 'yearly' }],
    ['leap day', { billing_anchor: '2028-02-29', next_renewal: '2028-02-29' }],
    ['trial with an end date', { is_trial: 1, trial_ends: '2027-01-08' }],
    ['status paused', { status: 'paused' }],
    ['status cancelled', { status: 'cancelled' }],
    ['usage daily', { usage_status: 'daily' }],
    ['usage weekly', { usage_status: 'weekly' }],
    ['usage monthly', { usage_status: 'monthly' }],
    ['usage rarely', { usage_status: 'rarely' }],
    ['usage never', { usage_status: 'never' }],
    ['value rating 1', { value_rating: 1 }],
    ['value rating 5', { value_rating: 5 }],
    ['needs JSON object', { needs: '{"hd":true,"screens":2}' }],
    ['needs 4095 chars', { needs: `{"a":"${'a'.repeat(4087)}"}` }],
    ['needs empty object', { needs: '{}' }],
    ['essential 1', { essential: 1 }],
    ['included via bundle', { included_via: 'bundle' }],
    ['included via phone plan', { included_via: 'phone_plan' }],
    ['included via credit card', { included_via: 'credit_card' }],
    ['included via other', { included_via: 'other' }],
    ['source ocr', { source: 'ocr' }],
    ['source csv', { source: 'csv' }],
    ['deleted row', { deleted_at: T }],
    ['catalog service with no custom name', { service_id: 'svc', custom_name: null }],
    ['owner account id', { owner_id: '0b5e5a2c-6f1d-4c7e-9a43-2d1f0e8b7c6a' }],
    ['no owner account', { owner_id: null }],
    ['text cents that convert losslessly', { amount_cents: '999' }],
  ])('%s', (_, o) => {
    expect(() => insertRow(db, 'subscriptions', sub(o))).not.toThrow();
  });

  test('catalog rows and queue rows', () => {
    insertRow(db, 'catalog_services', service({ id: 'svc', cancel_steps: '[{"en":"Open"}]' }));
    expect(() =>
      insertRow(db, 'catalog_plans', plan({ amount_cents: 0, currency: 'USD', region: 'US' })),
    ).not.toThrow();
    expect(() =>
      insertRow(
        db,
        'catalog_plans',
        plan({
          amount_cents: 2147483647,
          cycle: 'yearly',
          price_excludes_tax: 0,
          active: 0,
          last_verified_at: '2028-02-29',
        }),
      ),
    ).not.toThrow();
    expect(() => insertRow(db, 'sync_queue', queued({ op: 'delete' }))).not.toThrow();
    expect(() => insertRow(db, 'sync_queue', queued())).not.toThrow();
  });

  test('deleting a catalog service cascades to its plans', () => {
    insertRow(db, 'catalog_services', service({ id: 'svc' }));
    insertRow(db, 'catalog_plans', plan());
    db.execSync("DELETE FROM catalog_services WHERE id = 'svc'");
    expect(db.getAllSync('SELECT id FROM catalog_plans')).toEqual([]);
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
    ['reminders an empty string', { reminder_days: '' }],
    ['reminders a number', { reminder_days: '3' }],
    ['reminder bool', { reminder_days: '[true]' }],
    ['reminder real 3.0', { reminder_days: '[3.0]' }],
    ['11th reminder of an invalid value', { reminder_days: '[0,1,2,3,4,5,6,7,8,9,-1]' }],
    ['name 201 chars', { custom_name: 'a'.repeat(201) }],
    ['value rating 0', { value_rating: 0 }],
    ['fractional value rating', { value_rating: 4.5 }],
    ['needs 4096 chars', { needs: `{"a":"${'a'.repeat(4088)}"}` }],
    ['needs a JSON string', { needs: '"hd"' }],
    ['needs a JSON array', { needs: '[]' }],
    ['owner id 35 chars', { owner_id: 'a'.repeat(35) }],
    ['owner id 37 chars', { owner_id: 'a'.repeat(37) }],
    ['owner id empty', { owner_id: '' }],
    ['owner id an integer', { owner_id: 42 }],
    ['currency NULL', { currency: null }],
    ['currency with a space', { currency: 'CAD ' }],
    ['anchor with slashes', { billing_anchor: '2026/01/31' }],
    ['anchor with a time', { billing_anchor: '2026-01-31 00:00' }],
    ['anchor as an ISO instant', { billing_anchor: '2026-01-31T00:00:00Z' }],
    ['anchor as an integer', { billing_anchor: 20260131 }],
    ['impossible renewal date', { next_renewal: '2026-02-30' }],
    ['Feb 29 in a common year', { next_renewal: '2026-02-29' }],
    ['month 13', { next_renewal: '2026-13-01' }],
    ['impossible trial end', { is_trial: 1, trial_ends: '2027-02-30' }],
    ['10th reminder (index 9) out of range', { reminder_days: '[0,1,2,3,4,5,6,7,8,366]' }],
    ['nested reminder array', { reminder_days: '[[3]]' }],
    ['reminder in exponent form', { reminder_days: '[1e2]' }],
    ['needs JSON5 unquoted key', { needs: '{hd:true}' }],
    ['needs JSON5 trailing comma', { needs: '{"hd":true,}' }],
    ['renewal with a trailing space', { next_renewal: '2026-02-28 ' }],
    ['created_at missing', { created_at: null }],
  ])('subscription: %s', (_, o) => {
    expect(() => insertRow(db, 'subscriptions', sub(o))).toThrow(REJECTED);
  });

  test.each<[string, Record<string, unknown>]>([
    ['unknown service', { service_id: 'nope' }],
    ['currency EUR', { currency: 'EUR' }],
    ['negative price', { amount_cents: -1 }],
    ['price above int', { amount_cents: 2147483648 }],
    ['weekly cycle', { cycle: 'weekly' }],
    ['region MX', { region: 'MX' }],
    ['verified date not a date', { last_verified_at: '2026-12' }],
    ['impossible verified date', { last_verified_at: '2026-11-31' }],
    ['fractional price', { amount_cents: 9.99 }],
    ['currency lower case', { currency: 'usd' }],
    ['region lower case', { region: 'ca' }],
    ['quarterly cycle', { cycle: 'quarterly' }],
    ['price_excludes_tax 2', { price_excludes_tax: 2 }],
    ['active 2', { active: 2 }],
    ['no service', { service_id: null }],
  ])('catalog plan: %s', (_, o) => {
    insertRow(db, 'catalog_services', service({ id: 'svc' }));
    expect(() => insertRow(db, 'catalog_plans', plan(o))).toThrow(REJECTED);
  });

  test.each<[string, Record<string, unknown>]>([
    ['unknown op', { op: 'merge' }],
    ['unknown entity', { entity: 'usage_daily' }],
    ['op upper case', { op: 'UPSERT' }],
    ['row_id missing', { row_id: null }],
    ['queued_at missing', { queued_at: null }],
  ])('sync queue: %s', (_, o) => {
    expect(() => insertRow(db, 'sync_queue', queued(o))).toThrow(REJECTED);
  });

  test.each(['name', 'category', 'usage_measurable', 'regions', 'fetched_at'])(
    'catalog service: %s missing',
    (col) => {
      expect(() => insertRow(db, 'catalog_services', service({ [col]: null }))).toThrow(REJECTED);
    },
  );
});

// Instants must be exactly what Date#toISOString writes, so string order is time order.
describe('created_at / updated_at / deleted_at are toISOString instants', () => {
  const real = new Date(Date.UTC(2028, 1, 29, 23, 59, 59, 7)).toISOString();
  test.each(['created_at', 'updated_at', 'deleted_at'])('%s accepts toISOString output', (col) => {
    expect(() => insertRow(db, 'subscriptions', sub({ [col]: real }))).not.toThrow();
  });

  test.each(
    ['created_at', 'updated_at', 'deleted_at'].flatMap((col) =>
      [
        '2026-12-25T12:00:00Z',
        '2026-12-25T12:00:00.000+00:00',
        '2026-12-25 12:00:00.000Z',
        '2026-12-25T12:00:00.000',
        '2026-12-25T12:00:00.000z',
        '2026-12-25',
        '2026-02-30T12:00:00.000Z',
        '2026-12-31T24:00:00.000Z',
        '2026-12-25T12:00:00.0000Z',
        ` ${T}`,
        '',
      ].map((v): [string, string] => [col, v]),
    ),
  )('%s rejects %j', (col, v) => {
    expect(() => insertRow(db, 'subscriptions', sub({ [col]: v }))).toThrow(REJECTED);
  });

  // SQLite quirks, pinned: 'now' fails as a non-deterministic CHECK (still rejected); 24:00 of a day round-trips
  // (never written by toISOString, and it sorts where the next midnight does).
  test("'now' is rejected; 24:00:00.000 on a day is accepted", () => {
    expect(() => insertRow(db, 'subscriptions', sub({ created_at: 'now' }))).toThrow(
      /non-deterministic/,
    );
    expect(() =>
      insertRow(db, 'subscriptions', sub({ created_at: '2026-12-25T24:00:00.000Z' })),
    ).not.toThrow();
  });

  test('deleted_at may be NULL', () => {
    expect(() => insertRow(db, 'subscriptions', sub({ deleted_at: null }))).not.toThrow();
  });
});

// Documented, not a bug: the CHECK is length-only, so any 36-char text passes; the value comes from Supabase
// auth (always a UUID), never from user input.
describe('owner_id', () => {
  test.each([
    ['36 letters', 'a'.repeat(36)],
    ['36 spaces', ' '.repeat(36)],
    ['36 accented chars (72 bytes)', 'é'.repeat(36)],
    ['upper-case UUID', '0B5E5A2C-6F1D-4C7E-9A43-2D1F0E8B7C6A'],
  ])('accepts %s (length-only check)', (_, owner_id) => {
    expect(() => insertRow(db, 'subscriptions', sub({ owner_id }))).not.toThrow();
  });

  test.each<[string, unknown]>([
    ['a UUID without dashes (32)', '0b5e5a2c6f1d4c7e9a432d1f0e8b7c6a'],
    ['a braced UUID (38)', '{0b5e5a2c-6f1d-4c7e-9a43-2d1f0e8b7c6a}'],
    ['a 36-byte blob', new Uint8Array(36)],
    ['a real number', 1.5],
  ])('rejects %s', (_, owner_id) => {
    expect(() => insertRow(db, 'subscriptions', sub({ owner_id }))).toThrow(REJECTED);
  });

  test('is nullable with no default', () => {
    insertRow(db, 'subscriptions', sub({ id: 'o' }));
    expect(db.getFirstSync('SELECT owner_id FROM subscriptions')).toEqual({ owner_id: null });
    const col = db
      .getAllSync<{ name: string; notnull: number; dflt_value: unknown; type: string }>(
        'PRAGMA table_info(subscriptions)',
      )
      .find((c) => c.name === 'owner_id');
    expect(col).toEqual(expect.objectContaining({ type: 'TEXT', notnull: 0, dflt_value: null }));
  });
});
