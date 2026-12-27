// Catalog cache edges: the row-count check, bad values per column, removed services, all rows skipped,
// no row values in results, and the one-attempt launch refresh. Fake Supabase client; node:sqlite fixture.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { SQLiteDatabase } from 'expo-sqlite';

import { initLocalDb, type LocalDb } from '../client';
import { catalogFetchedAt, refreshCatalogIfStale } from '../catalog';
import { openTestDb } from '../__fixtures__/node-sqlite';

const OLD = new Date('2026-12-01T00:00:00.000Z');
const NOW = new Date('2026-12-26T12:00:00.000Z');
const svc = (o: Record<string, unknown> = {}) => ({
  id: 'netflix',
  name: 'Netflix',
  category: 'video',
  logo_url: 'https://example.test/logo.png',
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
  amount_cents: 1234,
  cycle: 'monthly',
  tier_rank: 1,
  features: { ads: true },
  bundle_includes: [],
  price_excludes_tax: true,
  source_url: 'https://example.test/pricing',
  last_verified_at: '2026-12-01',
  active: true,
  ...o,
});
type Reply = { data: unknown[] | null; error: unknown; count?: number | null };
// ok(data) counts the rows; ok(data, undefined) leaves the count out (no default for an explicit undefined).
const ok = (data: unknown[], ...count: [(number | null | undefined)?]): Reply =>
  count.length ? { data, error: null, count: count[0] } : { data, error: null, count: data.length };
const fake = (services: Reply | (() => never), plans: Reply = ok([])) => {
  const from = jest.fn((table: string) => ({
    select: jest.fn(async () => {
      const r = table === 'services_catalog' ? services : plans;
      return typeof r === 'function' ? r() : r;
    }),
  }));
  return { client: { from } as unknown as SupabaseClient, from };
};

let expo: SQLiteDatabase;
let db: LocalDb;
beforeEach(() => {
  expo = openTestDb();
  db = initLocalDb(expo);
});
const ids = (table: string) =>
  expo.getAllSync<{ id: string }>(`SELECT id FROM ${table} ORDER BY id`).map((r) => r.id);
const all = () => [
  expo.getAllSync('SELECT * FROM catalog_services ORDER BY id'),
  expo.getAllSync('SELECT * FROM catalog_plans ORDER BY id'),
];
const seed = async () => {
  const r = await refreshCatalogIfStale(db, fake(ok([svc()]), ok([plan()])).client, OLD);
  expect(r).toEqual({ status: 'refreshed', skipped: 0 });
};

describe('row-count check', () => {
  const two = [svc(), svc({ id: 'spotify' })];
  test.each<[string, number | null | undefined, string]>([
    ['equal', 2, 'refreshed'],
    ['one more (list cut short)', 3, 'failed'],
    ['one fewer', 1, 'failed'],
    ['null', null, 'failed'],
    ['missing', undefined, 'failed'],
  ])('services count %s', async (_, count, status) => {
    await seed();
    const before = all();
    const r = await refreshCatalogIfStale(db, fake(ok(two, count), ok([plan()])).client, NOW);
    expect(r).toEqual({ status, skipped: 0 });
    if (status === 'failed') expect(all()).toEqual(before);
    else expect(ids('catalog_services')).toEqual(['netflix', 'spotify']);
  });

  test.each<[string, number | null | undefined, string]>([
    ['equal', 2, 'refreshed'],
    ['one more', 3, 'failed'],
    ['one fewer', 1, 'failed'],
    ['null', null, 'failed'],
    ['missing', undefined, 'failed'],
  ])('plans count %s', async (_, count, status) => {
    await seed();
    const before = all();
    const plans = ok([plan(), plan({ id: 'netflix-std' })], count);
    const r = await refreshCatalogIfStale(db, fake(ok([svc()]), plans).client, NOW);
    expect(r).toEqual({ status, skipped: 0 });
    if (status === 'failed') expect(all()).toEqual(before);
    else expect(ids('catalog_plans')).toEqual(['netflix-basic', 'netflix-std']);
  });

  it('an empty plans list with count 0 fails and keeps the cache', async () => {
    await seed();
    const before = all();
    const r = await refreshCatalogIfStale(db, fake(ok([svc()]), ok([], 0)).client, NOW);
    expect(r).toEqual({ status: 'failed', skipped: 0 });
    expect(all()).toEqual(before);
  });

  test.each([
    ['services data null without an error', { data: null, error: null, count: 0 }, ok([])],
    ['plans data null without an error', ok([svc()]), { data: null, error: null, count: 0 }],
  ])('%s keeps the old cache', async (_, services, plans) => {
    await seed();
    const before = all();
    const r = await refreshCatalogIfStale(db, fake(services, plans).client, NOW);
    expect(r).toEqual({ status: 'failed', skipped: 0 });
    expect(all()).toEqual(before);
  });
});

const LINKS = [
  'logo_url',
  'cancel_url_en',
  'cancel_url_fr',
  'manage_plan_url_en',
  'manage_plan_url_fr',
];
describe('bad values from the server are skipped, the rest is written', () => {
  test.each<[string, Record<string, unknown>]>([
    ['regions null', { regions: null }],
    ['regions an object', { regions: { CA: true } }],
    ['regions a string', { regions: 'CA' }],
    ['name null', { name: null }],
    ['usage_measurable null', { usage_measurable: null }],
    ...LINKS.flatMap((col): [string, Record<string, unknown>][] => [
      [`${col} http://`, { [col]: 'http://example.test' }],
      [`${col} javascript:`, { [col]: 'javascript:alert(1)' }],
    ]),
  ])('service with %s', async (_, o) => {
    const services = ok([svc(), svc({ id: 'bad', ...o })]);
    const r = await refreshCatalogIfStale(db, fake(services, ok([plan()])).client, NOW);
    expect(r).toEqual({ status: 'refreshed', skipped: 1 });
    expect(ids('catalog_services')).toEqual(['netflix']);
    expect(ids('catalog_plans')).toEqual(['netflix-basic']);
  });

  test.each<[string, Record<string, unknown>]>([
    ['last_verified_at an instant', { last_verified_at: '2026-12-01T00:00:00Z' }],
    ['last_verified_at impossible', { last_verified_at: '2026-02-30' }],
    ['last_verified_at null', { last_verified_at: null }],
    ['tier_rank 1.5', { tier_rank: 1.5 }],
    ['tier_rank a word', { tier_rank: 'one' }],
    ['features an array', { features: ['hd'] }],
    ['features null', { features: null }],
    ['bundle_includes an object', { bundle_includes: { a: 1 } }],
    ['bundle_includes null', { bundle_includes: null }],
    ['source_url http://', { source_url: 'http://example.test' }],
    ['source_url javascript:', { source_url: 'javascript:alert(1)' }],
    ['region MX', { region: 'MX' }],
    ['cycle weekly', { cycle: 'weekly' }],
    ['amount_cents negative', { amount_cents: -1 }],
    ['amount_cents too large', { amount_cents: 2 ** 31 }],
    ['active null', { active: null }],
    ['active missing', { active: undefined }],
    ['price_excludes_tax 0', { price_excludes_tax: 0 }],
  ])('plan with %s', async (_, o) => {
    const plans = ok([plan(), plan({ id: 'bad', ...o })]);
    const r = await refreshCatalogIfStale(db, fake(ok([svc()]), plans).client, NOW);
    expect(r).toEqual({ status: 'refreshed', skipped: 1 });
    expect(ids('catalog_plans')).toEqual(['netflix-basic']);
  });
});

describe('removed services', () => {
  it('a cached plan goes with its service when the server drops the service', async () => {
    await seed();
    const spotify = ok([plan({ id: 'spotify-premium', service_id: 'spotify' })]);
    const r = await refreshCatalogIfStale(
      db,
      fake(ok([svc({ id: 'spotify' })]), spotify).client,
      NOW,
    );
    expect(r).toEqual({ status: 'refreshed', skipped: 0 });
    expect(ids('catalog_services')).toEqual(['spotify']);
    expect(ids('catalog_plans')).toEqual(['spotify-premium']);
  });

  it('a cached plan goes with its service even if the server still lists the plan', async () => {
    await seed();
    const services = ok([svc({ id: 'spotify' })]);
    await refreshCatalogIfStale(db, fake(services, ok([plan({ name: 'Basic v2' })])).client, NOW);
    expect(ids('catalog_services')).toEqual(['spotify']);
    expect(ids('catalog_plans')).toEqual([]);
    expect(expo.getAllSync('PRAGMA foreign_key_check')).toEqual([]);
  });
});

// Every service row skipped: the whole refresh rolls back ('failed', skipped = the services skipped), so bad
// rows never wipe or change the cache; fetched_at does not move, so the next launch tries again.
describe('every service row skipped', () => {
  const badAll = ok([svc({ regions: null }), svc({ id: 'spotify', logo_url: 'http://x.test' })]);

  it('fails and keeps the cache unchanged, and stays stale', async () => {
    await seed();
    const before = all();
    const r = await refreshCatalogIfStale(db, fake(badAll, ok([plan()])).client, NOW);
    expect(r).toEqual({ status: 'failed', skipped: 2 });
    expect(all()).toEqual(before);
    expect(catalogFetchedAt(db)).toBe(OLD.toISOString());
  });

  it('the rollback leaves changed, new and removed plans and their fetched_at as they were', async () => {
    await seed();
    const before = all();
    const plans = ok([plan({ name: 'Basic v2', amount_cents: 1 }), plan({ id: 'new-plan' })]);
    const r = await refreshCatalogIfStale(db, fake(badAll, plans).client, NOW);
    expect(r).toEqual({ status: 'failed', skipped: 2 });
    expect(all()).toEqual(before);
    expect(expo.getAllSync('SELECT name, amount_cents, fetched_at FROM catalog_plans')).toEqual([
      { name: 'Basic', amount_cents: 1234, fetched_at: OLD.toISOString() },
    ]);
  });

  it('on an empty cache writes nothing and stays stale', async () => {
    const r = await refreshCatalogIfStale(db, fake(badAll, ok([plan()])).client, NOW);
    expect(r).toEqual({ status: 'failed', skipped: 2 });
    expect(all()).toEqual([[], []]);
    expect(catalogFetchedAt(db)).toBeNull();
  });

  it('with one service written, the rest skipped, it is refreshed and counts every skipped row', async () => {
    await seed();
    const services = ok([
      svc({ id: 'bad1', regions: null }),
      svc(),
      svc({ id: 'bad2', name: null }),
    ]);
    // The plan of a skipped (never cached) service fails its foreign key: skipped too.
    const plans = ok([plan({ name: 'Basic v2' }), plan({ id: 'bad1-p', service_id: 'bad1' })]);
    const r = await refreshCatalogIfStale(db, fake(services, plans).client, NOW);
    expect(r).toEqual({ status: 'refreshed', skipped: 3 });
    expect(ids('catalog_services')).toEqual(['netflix']);
    expect(expo.getAllSync('SELECT id, name FROM catalog_plans')).toEqual([
      { id: 'netflix-basic', name: 'Basic v2' },
    ]);
    expect(catalogFetchedAt(db)).toBe(NOW.toISOString());
  });
});

describe('no row values leave the module', () => {
  const VALUES = /netflix|basic|1234|example\.test|https?:|ouvrir/i;
  const spies = () =>
    (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) =>
      jest.spyOn(console, m).mockImplementation(() => undefined),
    );
  afterEach(() => jest.restoreAllMocks());

  test.each<[string, () => ReturnType<typeof fake>]>([
    [
      'refreshed with skips',
      () => fake(ok([svc(), svc({ id: 'x', regions: null })]), ok([plan()])),
    ],
    [
      'a thrown error that quotes a row',
      () =>
        fake(() => {
          throw new Error('Netflix Basic 1234 https://example.test/pricing');
        }),
    ],
    [
      'a server error that quotes a row',
      () => fake({ data: null, error: { message: 'Netflix 1234 https://example.test' } }),
    ],
    ['a count mismatch', () => fake(ok([svc()], 9), ok([plan()]))],
  ])('%s: the result is status + count only and nothing is logged', async (_, make) => {
    const logs = spies();
    const r = await refreshCatalogIfStale(db, make().client, NOW);
    expect(Object.keys(r).sort()).toEqual(['skipped', 'status']);
    expect(typeof r.skipped).toBe('number');
    expect(JSON.stringify(r)).not.toMatch(VALUES);
    for (const spy of logs) expect(spy).not.toHaveBeenCalled();
  });

  it('a database error while writing does not reject or carry the row', async () => {
    const logs = spies();
    // A row that throws on read stands in for any unexpected error inside the transaction (it throws again
    // after its savepoint, when the ids of the rows to keep are collected); the valid rows keep that path.
    const broken = {
      get id(): string {
        throw new Error('Netflix 1234');
      },
    };
    const r = await refreshCatalogIfStale(db, fake(ok([svc()]), ok([plan(), broken])).client, NOW);
    expect(r).toEqual({ status: 'failed', skipped: 0 });
    expect(all()).toEqual([[], []]);
    for (const spy of logs) expect(spy).not.toHaveBeenCalled();
  });
});

describe('refreshCatalogAtLaunch', () => {
  // A fresh copy of the module per test: the launch promise is module state.
  const load = (client: unknown, getLocalDb: () => unknown) => {
    let mod!: typeof import('../catalog');
    const getDb = jest.fn(getLocalDb);
    jest.isolateModules(() => {
      jest.doMock('../../supabase', () => ({ supabase: client }));
      jest.doMock('../client', () => ({ ...jest.requireActual('../client'), getLocalDb: getDb }));
      mod = jest.requireActual<typeof import('../catalog')>('../catalog');
    });
    return { refresh: mod.refreshCatalogAtLaunch, getDb };
  };

  it('a second call in the same launch makes no second fetch', async () => {
    const { client, from } = fake(ok([svc()]), ok([plan()]));
    const { refresh, getDb } = load(client, () => db);
    const first = refresh();
    const second = refresh();
    expect(second).toBe(first);
    expect(await first).toEqual({ status: 'refreshed', skipped: 0 });
    expect(await refresh()).toEqual({ status: 'refreshed', skipped: 0 });
    expect(from).toHaveBeenCalledTimes(2); // services + plans, once
    expect(getDb).toHaveBeenCalledTimes(1);
  });

  it('a failed attempt is not retried in the same launch', async () => {
    const { client, from } = fake(ok([]));
    const { refresh } = load(client, () => db);
    expect(await refresh()).toEqual({ status: 'failed', skipped: 0 });
    expect(await refresh()).toEqual({ status: 'failed', skipped: 0 });
    expect(from).toHaveBeenCalledTimes(2);
  });

  test.each<[string, () => never]>([
    [
      'an Error',
      () => {
        throw new Error('Local database is at version 9');
      },
    ],
    [
      'a non-Error value',
      () => {
        throw 'boom';
      },
    ],
  ])('never rejects when getLocalDb throws %s, and fetches nothing', async (_, thrower) => {
    const { client, from } = fake(ok([svc()]));
    const { refresh } = load(client, thrower);
    await expect(refresh()).resolves.toEqual({ status: 'failed', skipped: 0 });
    expect(from).not.toHaveBeenCalled();
  });

  it('with no Supabase project it reports no-server and never rejects', async () => {
    const { refresh } = load(null, () => db);
    await expect(refresh()).resolves.toEqual({ status: 'no-server', skipped: 0 });
  });

  it('a fresh cache is not fetched', async () => {
    const seeded = await refreshCatalogIfStale(
      db,
      fake(ok([svc()]), ok([plan()])).client,
      new Date(),
    );
    expect(seeded.status).toBe('refreshed');
    const { client, from } = fake(ok([svc()]));
    const { refresh } = load(client, () => db);
    expect(await refresh()).toEqual({ status: 'fresh', skipped: 0 });
    expect(from).not.toHaveBeenCalled();
  });

  it('never rejects when the client throws synchronously', async () => {
    const client = {
      from: () => {
        throw new Error('Netflix');
      },
    };
    const { refresh } = load(client, () => db);
    await expect(refresh()).resolves.toEqual({ status: 'failed', skipped: 0 });
  });
});
