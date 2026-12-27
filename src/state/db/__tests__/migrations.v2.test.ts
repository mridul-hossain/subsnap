// Migration 2: rebuilt catalog tables (fetched_at format, JSON shapes, https links) and the upgrade from version 1.
import type { SQLiteDatabase } from 'expo-sqlite';

import { MIGRATIONS, migrate } from '../migrations';
import { insertRow, openTestDb } from '../__fixtures__/node-sqlite';

const T = '2026-12-25T12:00:00.000Z';
const REJECTED = /constraint failed|cannot store|malformed JSON/;

let db: SQLiteDatabase;
let n = 0;
beforeEach(() => {
  db = openTestDb();
  db.execSync('PRAGMA foreign_keys = ON');
  migrate(db);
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

test('upgrading from version 1 empties the catalog cache and keeps subscriptions', () => {
  const v1 = openTestDb();
  migrate(v1, MIGRATIONS.slice(0, 1));
  insertRow(
    v1,
    'catalog_services',
    service({ id: 'svc', fetched_at: '2026-12-25T12:00:00+00:00' }),
  );
  insertRow(v1, 'catalog_plans', plan());
  insertRow(v1, 'subscriptions', {
    id: 'keep',
    custom_name: 'Gym',
    amount_cents: 999,
    currency: 'CAD',
    cycle: 'monthly',
    billing_anchor: '2026-01-31',
    next_renewal: '2026-02-28',
    created_at: T,
    updated_at: T,
  });
  migrate(v1);
  expect(v1.getFirstSync('PRAGMA user_version')).toEqual({ user_version: MIGRATIONS.length });
  expect(v1.getAllSync('SELECT id FROM catalog_services')).toEqual([]);
  expect(v1.getAllSync('SELECT id FROM catalog_plans')).toEqual([]);
  expect(v1.getAllSync('SELECT id FROM subscriptions')).toEqual([{ id: 'keep' }]);
  expect(v1.getAllSync('PRAGMA index_list(catalog_plans)')).toContainEqual(
    expect.objectContaining({ name: 'catalog_plans_service_idx' }),
  );
});

// Postgres sends '+00:00'; the cache stores its own toISOString() time.
test.each(['2026-12-25T12:00:00+00:00', '2026-12-25T12:00:00Z', '2026-12-25 12:00:00.000Z', ''])(
  'fetched_at rejects %j on services and plans',
  (fetched_at) => {
    expect(() => insertRow(db, 'catalog_services', service({ fetched_at }))).toThrow(REJECTED);
    insertRow(db, 'catalog_services', service({ id: 'svc' }));
    expect(() => insertRow(db, 'catalog_plans', plan({ fetched_at }))).toThrow(REJECTED);
  },
);

test.each<[string, Record<string, unknown>]>([
  ['regions as an object', { regions: '{"CA":true}' }],
  ['regions as a string', { regions: '"CA"' }],
  ...[
    'logo_url',
    'cancel_url_en',
    'cancel_url_fr',
    'manage_plan_url_en',
    'manage_plan_url_fr',
  ].flatMap((col): [string, Record<string, unknown>][] => [
    [`${col} over http`, { [col]: 'http://example.test' }],
    [`${col} as javascript:`, { [col]: 'javascript:alert(1)' }],
    [
      `${col} as upper-case HTTPS (the server's LIKE is case-sensitive)`,
      { [col]: 'HTTPS://a.test' },
    ],
  ]),
  ['an unknown billed_via', { billed_via: 'paypal' }],
  ['an unknown usage_measurable', { usage_measurable: 'always' }],
  ['cancel_steps as an object', { cancel_steps: '{"steps":[]}' }],
  ['cancel_steps as a string', { cancel_steps: '"Open"' }],
])('catalog service rejects %s', (_, o) => {
  expect(() => insertRow(db, 'catalog_services', service(o))).toThrow(REJECTED);
});

test.each<[string, Record<string, unknown>]>([
  ['features as an array', { features: '["hd"]' }],
  ['features as null JSON', { features: 'null' }],
  ['bundle_includes as an object', { bundle_includes: '{}' }],
  ['source_url over http', { source_url: 'http://example.test' }],
])('catalog plan rejects %s', (_, o) => {
  insertRow(db, 'catalog_services', service({ id: 'svc' }));
  expect(() => insertRow(db, 'catalog_plans', plan(o))).toThrow(REJECTED);
});

test('every server value of billed_via and usage_measurable is accepted', () => {
  for (const billed_via of ['direct', 'app_store', 'google_play', 'mixed', null])
    insertRow(db, 'catalog_services', service({ billed_via }));
  for (const usage_measurable of ['phone_primary', 'partial', 'not_measurable'])
    insertRow(db, 'catalog_services', service({ usage_measurable }));
  expect(db.getAllSync('SELECT id FROM catalog_services')).toHaveLength(8);
});

type Kind = 'text' | 'url' | 'array' | 'object';
// A value of exactly `len` characters of each kind.
const sized = (kind: Kind, len: number) =>
  ({
    text: 'x'.repeat(len),
    url: `https://${'a'.repeat(len - 8)}`,
    array: `["${'a'.repeat(len - 4)}"]`,
    object: `{"a":"${'a'.repeat(len - 8)}"}`,
  })[kind];
const urls = [
  'logo_url',
  'cancel_url_en',
  'cancel_url_fr',
  'manage_plan_url_en',
  'manage_plan_url_fr',
];
test.each<[string, string, Kind, number]>([
  ...['id', 'name', 'category', 'android_package'].map((c): [string, string, Kind, number] => [
    'catalog_services',
    c,
    'text',
    200,
  ]),
  ...urls.map((c): [string, string, Kind, number] => ['catalog_services', c, 'url', 2048]),
  ['catalog_services', 'cancel_steps', 'array', 8192],
  ['catalog_services', 'regions', 'array', 200],
  ['catalog_plans', 'id', 'text', 200],
  ['catalog_plans', 'name', 'text', 200],
  ['catalog_plans', 'source_url', 'url', 2048],
  ['catalog_plans', 'features', 'object', 8192],
  ['catalog_plans', 'bundle_includes', 'array', 8192],
])('%s.%s takes %s up to %i characters', (table, col, kind, cap) => {
  if (table === 'catalog_plans') insertRow(db, 'catalog_services', service({ id: 'svc' }));
  const row = table === 'catalog_plans' ? plan : service;
  expect(() => insertRow(db, table, row({ [col]: sized(kind, cap) }))).not.toThrow();
  expect(() => insertRow(db, table, row({ [col]: sized(kind, cap + 1) }))).toThrow(REJECTED);
});

test('https links and NULL links are accepted', () => {
  insertRow(db, 'catalog_services', service({ id: 'svc', logo_url: 'https://a.test/l.png' }));
  insertRow(db, 'catalog_plans', plan({ source_url: 'https://a.test/p' }));
  insertRow(db, 'catalog_plans', plan({ source_url: null }));
  expect(db.getAllSync('SELECT source_url FROM catalog_plans ORDER BY id')).toHaveLength(2);
});
