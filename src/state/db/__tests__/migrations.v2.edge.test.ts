// Migration 2 edges: upgrade with foreign keys on (as on the device), re-running migrate(), and more bad values.
import type { SQLiteDatabase } from 'expo-sqlite';

import { MIGRATIONS, migrate } from '../migrations';
import { insertRow, openTestDb } from '../__fixtures__/node-sqlite';

const T = '2026-12-25T12:00:00.000Z';
const REJECTED = /constraint failed|cannot store|malformed JSON/;

const service = (o: Record<string, unknown> = {}) => ({
  id: 'svc',
  name: 'Service',
  category: 'video',
  usage_measurable: 'partial',
  regions: '["CA","US"]',
  fetched_at: T,
  ...o,
});
let n = 0;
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

const openV1 = () => {
  const db = openTestDb();
  db.execSync('PRAGMA foreign_keys = ON');
  migrate(db, MIGRATIONS.slice(0, 1));
  return db;
};
const openV2 = () => {
  const db = openTestDb();
  db.execSync('PRAGMA foreign_keys = ON');
  migrate(db);
  return db;
};
const version = (db: SQLiteDatabase) => db.getFirstSync('PRAGMA user_version');
const schemaSql = (db: SQLiteDatabase) =>
  db.getAllSync("SELECT name, sql FROM sqlite_master WHERE name LIKE 'catalog%' ORDER BY name");

describe('upgrade from version 1', () => {
  it('drops cached rows (v1 had no fetched_at format) with foreign keys on, as on the device', () => {
    const db = openV1();
    // v1 accepted values v2 rejects: an http link, a non-UTC fetched_at, regions as an object.
    insertRow(db, 'catalog_services', {
      ...service({ logo_url: 'http://a.test/l.png', regions: '{"CA":true}' }),
      fetched_at: 'yesterday',
    });
    insertRow(db, 'catalog_plans', plan({ features: '[]', fetched_at: 'yesterday' }));
    insertRow(db, 'catalog_plans', plan({ fetched_at: 'yesterday' }));
    insertRow(db, 'sync_queue', {
      entity: 'subscriptions',
      row_id: 'r1',
      op: 'upsert',
      queued_at: T,
    });

    migrate(db);

    expect(version(db)).toEqual({ user_version: 2 });
    expect(db.getAllSync('SELECT id FROM catalog_services')).toEqual([]);
    expect(db.getAllSync('SELECT id FROM catalog_plans')).toEqual([]);
    expect(db.getAllSync('SELECT row_id FROM sync_queue')).toEqual([{ row_id: 'r1' }]);
    expect(db.getAllSync('PRAGMA foreign_key_check')).toEqual([]);
    // The rebuilt table has the new checks.
    expect(() => insertRow(db, 'catalog_services', service({ fetched_at: 'yesterday' }))).toThrow(
      REJECTED,
    );
  });

  it('keeps version 1 and its rows when migration 2 fails part-way', () => {
    const db = openV1();
    insertRow(db, 'catalog_services', service());
    expect(() =>
      migrate(db, [...MIGRATIONS.slice(0, 1), `${MIGRATIONS[1]}\nSELECT * FROM no_such_table;`]),
    ).toThrow();
    expect(version(db)).toEqual({ user_version: 1 });
    expect(db.getAllSync('SELECT id FROM catalog_services')).toEqual([{ id: 'svc' }]);
  });
});

describe('migrate() on version 2', () => {
  it('is a no-op: rows, schema and version stay', () => {
    const db = openV2();
    insertRow(db, 'catalog_services', service());
    insertRow(db, 'catalog_plans', plan({ id: 'p1' }));
    const before = schemaSql(db);

    migrate(db);
    migrate(db);

    expect(version(db)).toEqual({ user_version: MIGRATIONS.length });
    expect(schemaSql(db)).toEqual(before);
    expect(db.getAllSync('SELECT id FROM catalog_services')).toEqual([{ id: 'svc' }]);
    expect(db.getAllSync('SELECT id FROM catalog_plans')).toEqual([{ id: 'p1' }]);
  });
});

describe('version 2 catalog checks', () => {
  let db: SQLiteDatabase;
  beforeEach(() => {
    db = openV2();
    insertRow(db, 'catalog_services', service());
  });

  test.each<[string, Record<string, unknown>]>([
    ['regions NULL', { regions: null }],
    ['regions as JSON null', { regions: 'null' }],
    ['regions as an object', { regions: '{}' }],
    ['regions as JSON5', { regions: "['CA',]" }],
    ['regions not JSON', { regions: 'CA,US' }],
    ['cancel_steps not JSON', { cancel_steps: '1. open' }],
    ['name NULL', { name: null }],
    ['logo_url with a leading space', { logo_url: ' https://a.test' }],
    ['logo_url as data:', { logo_url: 'data:text/html,x' }],
    ['cancel_url_en as file:', { cancel_url_en: 'file:///etc/hosts' }],
  ])('service rejects %s', (_, o) => {
    expect(() => insertRow(db, 'catalog_services', service({ id: 'svc-2', ...o }))).toThrow(
      REJECTED,
    );
  });

  test.each<[string, Record<string, unknown>]>([
    ['last_verified_at as an instant', { last_verified_at: '2026-12-01T00:00:00.000Z' }],
    ['last_verified_at impossible', { last_verified_at: '2026-02-30' }],
    ['last_verified_at not padded', { last_verified_at: '2026-2-3' }],
    ['last_verified_at empty', { last_verified_at: '' }],
    ['last_verified_at NULL', { last_verified_at: null }],
    ['tier_rank 1.5', { tier_rank: 1.5 }],
    ['tier_rank as a word', { tier_rank: 'one' }],
    ['tier_rank NULL', { tier_rank: null }],
    ['features as an array', { features: '[]' }],
    ['features as a string', { features: '"hd"' }],
    ['features as JSON5', { features: '{hd:true}' }],
    ['bundle_includes as JSON null', { bundle_includes: 'null' }],
    ['source_url over http', { source_url: 'http://a.test' }],
    ['source_url as javascript:', { source_url: 'javascript:alert(1)' }],
    ['region MX', { region: 'MX' }],
    ['currency EUR', { currency: 'EUR' }],
    ['cycle weekly', { cycle: 'weekly' }],
    ['amount_cents -1', { amount_cents: -1 }],
    ['amount_cents 9.99', { amount_cents: 9.99 }],
    ['amount_cents over 2^31-1', { amount_cents: 2147483648 }],
    ['price_excludes_tax 2', { price_excludes_tax: 2 }],
    ['active 2', { active: 2 }],
    ['service_id not cached', { service_id: 'missing' }],
  ])('plan rejects %s', (_, o) => {
    expect(() => insertRow(db, 'catalog_plans', plan(o))).toThrow(REJECTED);
  });

  it('accepts the limits and the defaults', () => {
    insertRow(db, 'catalog_plans', plan({ id: 'p0', amount_cents: 0, tier_rank: -1 }));
    insertRow(db, 'catalog_plans', plan({ id: 'pmax', amount_cents: 2147483647 }));
    insertRow(db, 'catalog_plans', plan({ id: 'p29', last_verified_at: '2028-02-29' }));
    expect(
      db.getFirstSync(
        "SELECT features, bundle_includes, price_excludes_tax, active FROM catalog_plans WHERE id = 'p0'",
      ),
    ).toEqual({ features: '{}', bundle_includes: '[]', price_excludes_tax: 1, active: 1 });
  });

  it('removes the plans of a removed service', () => {
    insertRow(db, 'catalog_plans', plan({ id: 'p1' }));
    db.execSync("DELETE FROM catalog_services WHERE id = 'svc'");
    expect(db.getAllSync('SELECT id FROM catalog_plans')).toEqual([]);
  });

  // Same as the server's case-sensitive LIKE 'https://%'. The upper-case HTTPS case is in migrations.v2.test.ts.
  const LINKS = [
    'logo_url',
    'cancel_url_en',
    'cancel_url_fr',
    'manage_plan_url_en',
    'manage_plan_url_fr',
  ];
  test.each(
    ['Https://a.test', 'https:/a.test', 'https:a.test', 'https//a.test'].flatMap((v) => [
      ...LINKS.map((col): [string, string, string] => ['catalog_services', col, v]),
      ['catalog_plans', 'source_url', v] as [string, string, string],
    ]),
  )('%s.%s rejects %j', (table, col, value) => {
    const row = table === 'catalog_plans' ? plan : service;
    expect(() => insertRow(db, table, row({ id: 'x', [col]: value }))).toThrow(REJECTED);
  });

  it("accepts a bare 'https://' and wildcard characters, as the server does", () => {
    insertRow(db, 'catalog_services', service({ id: 's1', logo_url: 'https://' }));
    insertRow(db, 'catalog_plans', plan({ source_url: 'https://a.test/?q=[*]%_' }));
  });

  it('cancel_steps takes an empty array or NULL', () => {
    insertRow(db, 'catalog_services', service({ id: 's1', cancel_steps: '[]' }));
    insertRow(db, 'catalog_services', service({ id: 's2', cancel_steps: null }));
    expect(
      db.getAllSync("SELECT cancel_steps FROM catalog_services WHERE id LIKE 's_' ORDER BY id"),
    ).toEqual([{ cancel_steps: '[]' }, { cancel_steps: null }]);
  });

  // Server: billed_via nullable, usage_measurable NOT NULL; both IN lists are case-sensitive.
  test.each<[string, Record<string, unknown>]>([
    ['billed_via in another case', { billed_via: 'Direct' }],
    ['billed_via empty', { billed_via: '' }],
    ['usage_measurable NULL', { usage_measurable: null }],
    ['usage_measurable in another case', { usage_measurable: 'PARTIAL' }],
    ['usage_measurable empty', { usage_measurable: '' }],
  ])('service rejects %s', (_, o) => {
    expect(() => insertRow(db, 'catalog_services', service({ id: 'x', ...o }))).toThrow(REJECTED);
  });

  it('caps count characters, not bytes', () => {
    insertRow(db, 'catalog_services', service({ id: 's1', name: 'é'.repeat(200) }));
    expect(() =>
      insertRow(db, 'catalog_services', service({ id: 's2', name: 'é'.repeat(201) })),
    ).toThrow(REJECTED);
  });
});
