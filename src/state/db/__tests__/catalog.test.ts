// Catalog cache: staleness, the one-transaction replace, skipped rows and failures that keep the old cache.
// The Supabase client is a fake (no network); SQLite is the node:sqlite fixture.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { SQLiteDatabase } from 'expo-sqlite';

import { initLocalDb, type LocalDb } from '../client';
import { catalogFetchedAt, refreshCatalogAtLaunch, refreshCatalogIfStale } from '../catalog';
import { openTestDb } from '../__fixtures__/node-sqlite';

jest.mock('../client', () => ({ ...jest.requireActual('../client'), getLocalDb: jest.fn() }));

const OLD = new Date('2026-12-01T00:00:00.000Z');
const NOW = new Date('2026-12-26T12:00:00.000Z');
const svc = (o: Record<string, unknown> = {}) => ({
  id: 'netflix',
  name: 'Netflix',
  category: 'video',
  logo_url: null,
  cancel_url_en: 'https://example.test/cancel',
  cancel_url_fr: null,
  cancel_steps: [{ en: 'Open', fr: 'Ouvrir' }],
  manage_plan_url_en: null,
  manage_plan_url_fr: null,
  billed_via: 'direct',
  android_package: null,
  usage_measurable: 'partial',
  regions: ['CA', 'US'],
  ...o,
});
const plan = (o: Record<string, unknown> = {}) => ({
  id: 'netflix-basic',
  service_id: 'netflix',
  name: 'Basic',
  region: 'CA',
  currency: 'CAD',
  amount_cents: 999,
  cycle: 'monthly',
  tier_rank: 1,
  features: { ads: true },
  bundle_includes: [],
  price_excludes_tax: true,
  source_url: null,
  last_verified_at: '2026-12-01',
  active: true,
  ...o,
});
type Reply = { data: unknown[] | null; error: unknown; count?: number | null };
const ok = (data: unknown[]): Reply => ({ data, error: null, count: data.length });
const answer = (r: Reply | Error) => async (_cols: string, _opts: unknown) => {
  if (r instanceof Error) throw r;
  return r;
};
const fake = (services: Reply | Error, plans: Reply | Error = ok([])) => {
  const select = jest.fn(answer(services));
  const from = jest.fn((table: string) => ({
    select: table === 'services_catalog' ? select : answer(plans),
  }));
  return { client: { from } as unknown as SupabaseClient, from, select };
};
const rows = (table: string) => expo.getAllSync(`SELECT * FROM ${table} ORDER BY id`);

let expo: SQLiteDatabase;
let db: LocalDb;
beforeEach(() => {
  expo = openTestDb();
  db = initLocalDb(expo);
});
const seed = () => refreshCatalogIfStale(db, fake(ok([svc()]), ok([plan()])).client, OLD);

test('an empty cache is fetched with explicit columns and mapped column by column', async () => {
  const { client, select } = fake(ok([svc()]), ok([plan()]));
  expect(await refreshCatalogIfStale(db, client, NOW)).toEqual({ status: 'refreshed', skipped: 0 });
  expect(select.mock.calls[0]![0]).not.toMatch(/\*/);
  expect(select.mock.calls[0]![1]).toEqual({ count: 'exact' });
  expect(rows('catalog_services')).toEqual([
    expect.objectContaining({
      cancel_url_en: 'https://example.test/cancel',
      cancel_steps: '[{"en":"Open","fr":"Ouvrir"}]',
      regions: '["CA","US"]',
      fetched_at: NOW.toISOString(),
    }),
  ]);
  expect(rows('catalog_plans')).toEqual([
    expect.objectContaining({ amount_cents: 999, features: '{"ads":true}', bundle_includes: '[]' }),
  ]);
  expect(rows('catalog_plans')[0]).toMatchObject({ price_excludes_tax: 1, active: 1 });
  expect(catalogFetchedAt(db)).toBe(NOW.toISOString());
});

test('a cache under 7 days old is not fetched; at 7 days it is', async () => {
  await seed();
  const { client, from } = fake(ok([svc()]), ok([plan()]));
  expect(await refreshCatalogIfStale(db, client, new Date('2026-12-07T23:59:59.999Z'))).toEqual({
    status: 'fresh',
    skipped: 0,
  });
  expect(from).not.toHaveBeenCalled();
  expect((await refreshCatalogIfStale(db, client, new Date('2026-12-08'))).status).toBe(
    'refreshed',
  );
});

test('with no Supabase project the app stays local-only', async () => {
  expect(await refreshCatalogIfStale(db, null, NOW)).toEqual({ status: 'no-server', skipped: 0 });
});

test('updates changed rows and removes rows (and their plans) the server no longer lists', async () => {
  await seed();
  const services = ok([svc({ id: 'spotify', name: 'Spotify' }), svc({ name: 'Netflix CA' })]);
  const plans = ok([plan({ id: 'spotify-premium', service_id: 'spotify' })]);
  await refreshCatalogIfStale(db, fake(services, plans).client, NOW);
  expect(rows('catalog_services')).toMatchObject([{ name: 'Netflix CA' }, { id: 'spotify' }]);
  expect(rows('catalog_plans')).toMatchObject([{ id: 'spotify-premium' }]);
});

// The default on plans keeps the arity at 2, so Jest does not take a third parameter as `done`.
test.each<[string, Reply | Error, Reply?]>([
  ['offline (the request rejects)', new Error('Network request failed')],
  ['a server error', { data: null, error: { message: 'boom' }, count: null }],
  ['a plans error', ok([svc()]), { data: null, error: { message: 'boom' }, count: null }],
  ['no plans while plans are cached (e.g. a read policy removed)', ok([svc()]), ok([])],
  ['no services (e.g. a read policy removed)', ok([])],
  ['a list cut at max_rows', { ...ok([svc()]), count: 1001 }],
])('%s keeps the old cache', async (_, services, plans = ok([])) => {
  await seed();
  const before = [rows('catalog_services'), rows('catalog_plans')];
  const result = await refreshCatalogIfStale(db, fake(services, plans).client, NOW);
  expect(result).toEqual({ status: 'failed', skipped: 0 });
  expect([rows('catalog_services'), rows('catalog_plans')]).toEqual(before);
});

test('rows that fail the local checks are skipped and counted; a skipped row keeps its old version', async () => {
  await seed();
  const bad = [
    plan({ id: 'cur', currency: 'EUR' }),
    plan({ id: 'cents', amount_cents: 9.99 }),
    plan({ id: 'feat', features: ['hd'] }),
    plan({ id: 'tax', price_excludes_tax: 'false' }),
    plan({ id: 'src', source_url: 'http://example.test' }),
    plan({ id: 'orphan', service_id: 'missing' }),
    plan({ name: 'Basic v2', active: 1 }),
  ];
  const services = ok([svc(), svc({ id: 'regions', regions: 'CA' })]);
  const plans = ok([plan({ id: 'good' }), ...bad]);
  const result = await refreshCatalogIfStale(db, fake(services, plans).client, NOW);
  expect(result).toEqual({ status: 'refreshed', skipped: 8 });
  expect(rows('catalog_services')).toMatchObject([
    { id: 'netflix', fetched_at: NOW.toISOString() },
  ]);
  expect(rows('catalog_plans')).toMatchObject([
    { id: 'good' },
    { id: 'netflix-basic', name: 'Basic', fetched_at: OLD.toISOString() },
  ]);
});

test('no plans is a refresh while no plan is cached (services seeded before plans)', async () => {
  const first = await refreshCatalogIfStale(db, fake(ok([svc()]), ok([])).client, OLD);
  expect(first).toEqual({ status: 'refreshed', skipped: 0 });
  const again = fake(ok([svc({ name: 'Netflix CA' })]), ok([])).client;
  expect(await refreshCatalogIfStale(db, again, NOW)).toEqual({ status: 'refreshed', skipped: 0 });
  expect(rows('catalog_services')).toMatchObject([
    { name: 'Netflix CA', fetched_at: NOW.toISOString() },
  ]);
  expect(rows('catalog_plans')).toEqual([]);
  expect(catalogFetchedAt(db)).toBe(NOW.toISOString());
});

test('when every service row is skipped nothing is written and the refresh fails', async () => {
  await seed();
  const before = [rows('catalog_services'), rows('catalog_plans')];
  const services = ok([svc({ regions: 'CA' }), svc({ id: 'b', category: null })]);
  const plans = ok([plan({ name: 'Changed' }), plan({ id: 'new' })]);
  const result = await refreshCatalogIfStale(db, fake(services, plans).client, NOW);
  expect(result).toEqual({ status: 'failed', skipped: 2 });
  expect([rows('catalog_services'), rows('catalog_plans')]).toEqual(before);
});

test('an error after some rows are written rolls the whole refresh back', async () => {
  await seed();
  const before = [rows('catalog_services'), rows('catalog_plans')];
  const broken = {
    get id(): string {
      throw new Error('bad row');
    },
  };
  const { client } = fake(ok([svc({ name: 'Changed' }), svc({ id: 'new' })]), ok([broken]));
  expect((await refreshCatalogIfStale(db, client, NOW)).status).toBe('failed');
  expect([rows('catalog_services'), rows('catalog_plans')]).toEqual(before);
});

test('the launch refresh runs once and never rejects, even when the database cannot open', async () => {
  const { getLocalDb } = jest.requireMock<{ getLocalDb: jest.Mock }>('../client');
  getLocalDb.mockImplementation(() => {
    throw new Error('newer version');
  });
  const first = refreshCatalogAtLaunch();
  expect(refreshCatalogAtLaunch()).toBe(first);
  expect(await first).toEqual({ status: 'failed', skipped: 0 });
  expect(getLocalDb).toHaveBeenCalledTimes(1);
});
