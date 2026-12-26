// JSON columns take strict RFC 8259 text only: what JSON.parse (drizzle json mode) can read back.
import type { SQLiteDatabase } from 'expo-sqlite';

import { migrate } from '../migrations';
import { insertRow, openTestDb } from '../__fixtures__/node-sqlite';

const T = '2026-12-25T12:00:00.000Z';
// SQLite's messages for CHECK and NOT NULL failures and JSON functions raising inside a CHECK.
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

test.each(['null', 'true', '1', '"{}"', '[{}]'])('needs rejects the non-object %s', (needs) => {
  expect(() => insertRow(db, 'subscriptions', sub({ needs }))).toThrow(REJECTED);
});

// The server checks the catalog; locally only NOT NULL and strict JSON (what JSON.parse can read) guard it.
const catalogJson = ['regions', 'cancel_steps', 'features', 'bundle_includes'] as const;
type CatalogJson = (typeof catalogJson)[number];
const insertCatalog = (col: CatalogJson, value: unknown) => {
  if (col === 'regions' || col === 'cancel_steps') {
    insertRow(db, 'catalog_services', service({ [col]: value }));
  } else {
    insertRow(db, 'catalog_services', service({ id: 'svc' }));
    insertRow(db, 'catalog_plans', plan({ [col]: value }));
  }
};

test.each(
  catalogJson.flatMap((col) =>
    [...JSON5_OBJECTS, ...JSON5_ARRAYS].map((v): [CatalogJson, string] => [col, v]),
  ),
)('%s rejects JSON5 %j', (col, value) => {
  isJson5Only(value);
  expect(() => insertCatalog(col, value)).toThrow(REJECTED);
});

test.each<[CatalogJson, unknown]>([
  ['regions', '["CA",]'],
  ['regions', 'CA,US'],
  ['regions', ''],
  ['cancel_steps', "['Open']"],
  ['cancel_steps', ''],
  ['features', '{ads:false}'],
  ['features', ''],
  ['features', null],
  ['bundle_includes', '["svc",]'],
  ['bundle_includes', ' '],
  ['bundle_includes', null],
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

test.each<[CatalogJson, string]>([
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
