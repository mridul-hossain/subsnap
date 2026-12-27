// Empty plans list (owner decision): fails only while the cache holds a plan; with no plan cached the refresh
// writes the services and moves fetched_at. An empty services list always fails. Fake client; node:sqlite.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { SQLiteDatabase } from 'expo-sqlite';

import { initLocalDb, type LocalDb } from '../client';
import { catalogFetchedAt, refreshCatalogIfStale } from '../catalog';
import { openTestDb } from '../__fixtures__/node-sqlite';

const OLD = new Date('2026-12-01T00:00:00.000Z');
const NOW = new Date('2026-12-26T12:00:00.000Z');
const svc = (id: string) => ({
  id,
  name: 'Service',
  category: 'video',
  logo_url: null,
  cancel_url_en: null,
  cancel_url_fr: null,
  cancel_steps: null,
  manage_plan_url_en: null,
  manage_plan_url_fr: null,
  billed_via: null,
  android_package: null,
  usage_measurable: 'partial',
  regions: ['CA', 'US'],
});
const plan = (id: string, service_id: string) => ({
  id,
  service_id,
  name: 'Basic',
  region: 'CA',
  currency: 'CAD',
  amount_cents: 999,
  cycle: 'monthly',
  tier_rank: 1,
  features: {},
  bundle_includes: [],
  price_excludes_tax: true,
  source_url: null,
  last_verified_at: '2026-12-01',
  active: true,
});
const reply = (data: unknown[], count = data.length) => ({ data, error: null, count });
const client = (services: unknown[], plans: unknown[], plansCount = plans.length) =>
  ({
    from: (table: string) => ({
      select: async () =>
        table === 'services_catalog' ? reply(services) : reply(plans, plansCount),
    }),
  }) as unknown as SupabaseClient;

let expo: SQLiteDatabase;
let db: LocalDb;
beforeEach(() => {
  expo = openTestDb();
  db = initLocalDb(expo);
});
const all = () => [
  expo.getAllSync('SELECT * FROM catalog_services ORDER BY id'),
  expo.getAllSync('SELECT * FROM catalog_plans ORDER BY id'),
];
const ids = (table: string) =>
  expo.getAllSync<{ id: string }>(`SELECT id FROM ${table} ORDER BY id`).map((r) => r.id);
const refresh = (services: unknown[], plans: unknown[], at = NOW, plansCount?: number) =>
  refreshCatalogIfStale(db, client(services, plans, plansCount), at);

test('no plan cached: an empty plans list refreshes, writes services and drops unlisted ones', async () => {
  expect(await refresh([svc('netflix'), svc('spotify')], [], OLD)).toEqual({
    status: 'refreshed',
    skipped: 0,
  });
  expect(await refresh([svc('netflix'), svc('disney')], [])).toEqual({
    status: 'refreshed',
    skipped: 0,
  });
  expect(ids('catalog_services')).toEqual(['disney', 'netflix']);
  expect(ids('catalog_plans')).toEqual([]);
  expect(catalogFetchedAt(db)).toBe(NOW.toISOString());
});

test('exactly one cached plan: an empty plans list fails and keeps the cache', async () => {
  await refresh([svc('netflix')], [plan('netflix-basic', 'netflix')], OLD);
  const before = all();
  expect(await refresh([svc('netflix')], [])).toEqual({ status: 'failed', skipped: 0 });
  expect(all()).toEqual(before);
  expect(catalogFetchedAt(db)).toBe(OLD.toISOString());
});

test('cached plans all for services the server drops: an empty plans list still fails', async () => {
  await refresh(
    [svc('netflix'), svc('spotify')],
    [plan('netflix-basic', 'netflix'), plan('spotify-premium', 'spotify')],
    OLD,
  );
  const before = all();
  expect(await refresh([svc('disney')], [])).toEqual({ status: 'failed', skipped: 0 });
  expect(all()).toEqual(before);
});

test('an empty plans list whose count says 3 fails, with or without cached plans', async () => {
  expect(await refresh([svc('netflix')], [], NOW, 3)).toEqual({ status: 'failed', skipped: 0 });
  expect(all()).toEqual([[], []]);
  await refresh([svc('netflix')], [plan('netflix-basic', 'netflix')], OLD);
  const before = all();
  expect(await refresh([svc('netflix')], [], NOW, 3)).toEqual({ status: 'failed', skipped: 0 });
  expect(all()).toEqual(before);
});

test('an empty services list still fails when no plan is cached', async () => {
  await refresh([svc('netflix')], [], OLD);
  const before = all();
  expect(await refresh([], [])).toEqual({ status: 'failed', skipped: 0 });
  expect(all()).toEqual(before);
});

test('no plan cached and every service row skipped: still a rollback', async () => {
  await refresh([svc('netflix')], [], OLD);
  const before = all();
  const bad = { ...svc('netflix'), regions: null };
  expect(await refresh([bad], [])).toEqual({ status: 'failed', skipped: 1 });
  expect(all()).toEqual(before);
});
