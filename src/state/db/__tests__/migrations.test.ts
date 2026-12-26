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
// SQLite's messages for CHECK, NOT NULL and FOREIGN KEY failures, STRICT type errors, and the JSON functions
// inside a CHECK raising on text that is not JSON.
const REJECTED = /constraint failed|cannot store|malformed JSON/;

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

  test('refuses a database left by a newer app version and changes nothing', () => {
    db.execSync(`PRAGMA user_version = ${MIGRATIONS.length + 1}`);
    expect(() => migrate(db)).toThrow(/newer app version/);
    expect(version(db)).toBe(MIGRATIONS.length + 1);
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
    ['10 reminders, last at 365', { reminder_days: '[0,1,2,3,4,5,6,7,8,365]' }],
    ['reminders with JSON whitespace', { reminder_days: ' [ 3 , 7 ] ' }],
    ['reminders over several lines', { reminder_days: '[\n\t3,\r\n  7\n]' }],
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
    ['custom with NULL days', { cycle: 'custom', cycle_days: null }],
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

  // The server checks the catalog; locally only NOT NULL and strict JSON (what JSON.parse can read) guard it.
  test.each<[string, Record<string, unknown>]>([
    ['regions JSON5', { regions: '["CA",]' }],
    ['regions not JSON', { regions: 'CA,US' }],
    ['cancel_steps JSON5', { cancel_steps: "['Open']" }],
  ])('catalog service: %s', (_, o) => {
    expect(() => insertRow(db, 'catalog_services', service(o))).toThrow(REJECTED);
  });

  test.each<[string, Record<string, unknown>]>([
    ['features JSON5', { features: '{ads:false}' }],
    ['features not JSON', { features: '' }],
    ['bundle_includes JSON5', { bundle_includes: '["svc",]' }],
  ])('catalog plan JSON: %s', (_, o) => {
    insertRow(db, 'catalog_services', service({ id: 'svc' }));
    expect(() => insertRow(db, 'catalog_plans', plan(o))).toThrow(REJECTED);
  });

  test.each(['name', 'category', 'usage_measurable', 'regions', 'fetched_at'])(
    'catalog service: %s missing',
    (col) => {
      expect(() => insertRow(db, 'catalog_services', service({ [col]: null }))).toThrow(REJECTED);
    },
  );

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
  });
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

// Regression: json_type() accepts JSON5 (SQLite >= 3.42), so these passed the CHECK but JSON.parse (drizzle json
// mode) throws when the row is read back.
describe('reminder_days must be strict JSON', () => {
  test.each(['[3,]', '[0x10]', '[3,/*c*/7]', '[+3]'])('rejects %s', (reminder_days) => {
    expect(() => JSON.parse(reminder_days)).toThrow();
    expect(() => insertRow(db, 'subscriptions', sub({ reminder_days }))).toThrow(REJECTED);
  });
});

describe('tester: newer database, strict JSON and owner id', () => {
  test('a newer database throws before any write, with no row values in the message', () => {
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

  test('a newer database opens no transaction and runs no SQL', () => {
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

  // Each value is JSON5 that SQLite reads (json_valid(x, 2) = 1, so the old json_type() checks let it through)
  // but JSON.parse rejects: drizzle could store it and then fail to read the row back.
  const JSON5_OBJECTS = [
    "{'hd':true}",
    '{"s":\'x\'}',
    '{"n":0x2}',
    '{"n":.5}',
    '{"n":5.}',
    '{"n":+1}',
    '{"n":Infinity}',
    '{"n":NaN}',
    '{"s":"\\x41"}',
    '{"s":"a\\\nb"}',
    '{"s":"\\v"}',
    '{"s":"\\0"}',
    '{"s":"a\tb"}',
    '{"hd":true}//c',
    '{/*c*/"hd":true}',
    '\u00a0{"hd":true}',
    '{"hd":true}\u2028',
    '\ufeff{"hd":true}',
    '{"hd":true\u000b}',
    '{\f"hd":true}',
  ];
  const JSON5_ARRAYS = [
    '[3]//c',
    '\u00a0[3]',
    '[3]\u2028',
    '\ufeff[3]',
    '[3\u000b]',
    '[\f3]',
    '[3,\u20297]',
  ];
  const isJson5Only = (text: string) => {
    expect(() => JSON.parse(text)).toThrow();
    expect(db.getFirstSync(`SELECT json_valid('${text.replace(/'/g, "''")}', 2) AS ok`)).toEqual({
      ok: 1,
    });
  };

  test.each(JSON5_OBJECTS)('needs rejects JSON5 %j', (needs) => {
    isJson5Only(needs);
    expect(() => insertRow(db, 'subscriptions', sub({ needs }))).toThrow(REJECTED);
  });

  test.each(JSON5_ARRAYS)('reminder_days rejects JSON5 %j', (reminder_days) => {
    isJson5Only(reminder_days);
    expect(() => insertRow(db, 'subscriptions', sub({ reminder_days }))).toThrow(REJECTED);
  });

  const catalogJson = ['regions', 'cancel_steps', 'features', 'bundle_includes'] as const;
  const insertCatalog = (col: (typeof catalogJson)[number], value: unknown) => {
    if (col === 'regions' || col === 'cancel_steps') {
      insertRow(db, 'catalog_services', service({ [col]: value }));
    } else {
      insertRow(db, 'catalog_services', service({ id: 'svc' }));
      insertRow(db, 'catalog_plans', plan({ [col]: value }));
    }
  };

  test.each(
    catalogJson.flatMap((col) =>
      [...JSON5_OBJECTS, ...JSON5_ARRAYS].map((v): [(typeof catalogJson)[number], string] => [
        col,
        v,
      ]),
    ),
  )('%s rejects JSON5 %j', (col, value) => {
    isJson5Only(value);
    expect(() => insertCatalog(col, value)).toThrow(REJECTED);
  });

  test.each<[(typeof catalogJson)[number], unknown]>([
    ['regions', ''],
    ['cancel_steps', ''],
    ['features', ''],
    ['bundle_includes', ' '],
    ['features', null],
    ['bundle_includes', null],
    ['regions', null],
  ])('%s rejects %j', (col, value) => {
    expect(() => insertCatalog(col, value)).toThrow(REJECTED);
  });

  // Strict JSON with RFC 8259 whitespace (space, tab, CR, LF) and escapes: accepted, and JSON.parse reads it back.
  test.each<[string, Record<string, unknown>]>([
    ['needs with whitespace', { needs: ' {\n\t"hd" : true ,\r\n "screens": 2 } ' }],
    ['needs nested', { needs: '{"a":{"b":[1,2,null]},"c":-0.5e-3}' }],
    ['needs with escapes', { needs: '{"s":"\\u00e9\\ud83d\\ude00\\n\\/\\"","\\u0000":"\\t"}' }],
    ['needs with raw UTF-8', { needs: '{"nom":"Télé ✓ 😀"}' }],
    ['reminders with every RFC whitespace', { reminder_days: '\t[\r\n3 ,\t7\n]\r\n' }],
  ])('subscription accepts %s', (_, o) => {
    insertRow(db, 'subscriptions', sub({ id: 'json', ...o }));
    const [col, text] = Object.entries(o)[0]!;
    const row = db.getFirstSync<Record<string, string>>(`SELECT ${col} FROM subscriptions`);
    expect(row?.[col]).toBe(text);
    expect(() => JSON.parse(text as string)).not.toThrow();
  });

  test.each<[(typeof catalogJson)[number], string]>([
    ['regions', ' [ "CA" ,\r\n "US" ] '],
    ['regions', '[]'],
    ['cancel_steps', '\n[\t{"en":"Ouvrir \\u00e9","fr":"Ouvrir é"}\n]'],
    ['cancel_steps', '{"steps":[]}'],
    ['features', ' { "ads" : false , "hd" : true } '],
    ['features', '{}'],
    ['bundle_includes', '\t[ "svc" ]\r\n'],
    ['bundle_includes', '[]'],
  ])('%s accepts strict JSON %j', (col, value) => {
    expect(() => JSON.parse(value)).not.toThrow();
    expect(() => insertCatalog(col, value)).not.toThrow();
  });

  test('cancel_steps may be NULL; catalog defaults are strict JSON', () => {
    insertRow(db, 'catalog_services', service({ id: 'svc', cancel_steps: null }));
    insertRow(db, 'catalog_plans', plan({ id: 'p' }));
    const row = db.getFirstSync<{ features: string; bundle_includes: string }>(
      'SELECT features, bundle_includes FROM catalog_plans',
    );
    expect(row).toEqual({ features: '{}', bundle_includes: '[]' });
  });

  test.each(['null', 'true', '1', '"{}"', '[{}]'])('needs rejects the non-object %s', (needs) => {
    expect(() => insertRow(db, 'subscriptions', sub({ needs }))).toThrow(REJECTED);
  });

  // Documented, not a bug: the CHECK is length-only, so any 36-char text passes; the value comes from Supabase
  // auth (always a UUID), never from user input.
  test.each([
    ['36 letters', 'a'.repeat(36)],
    ['36 spaces', ' '.repeat(36)],
    ['36 accented chars (72 bytes)', 'é'.repeat(36)],
    ['upper-case UUID', '0B5E5A2C-6F1D-4C7E-9A43-2D1F0E8B7C6A'],
  ])('owner_id accepts %s (length-only check)', (_, owner_id) => {
    expect(() => insertRow(db, 'subscriptions', sub({ owner_id }))).not.toThrow();
  });

  test.each<[string, unknown]>([
    ['a UUID without dashes (32)', '0b5e5a2c6f1d4c7e9a432d1f0e8b7c6a'],
    ['a braced UUID (38)', '{0b5e5a2c-6f1d-4c7e-9a43-2d1f0e8b7c6a}'],
    ['a 36-byte blob', new Uint8Array(36)],
    ['a real number', 1.5],
  ])('owner_id rejects %s', (_, owner_id) => {
    expect(() => insertRow(db, 'subscriptions', sub({ owner_id }))).toThrow(REJECTED);
  });

  test('owner_id is nullable with no default', () => {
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
