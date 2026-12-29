import type { SQLiteDatabase } from 'expo-sqlite';

import { listCatalogServices, listServicePlans } from '../catalog';
import { initLocalDb, type LocalDb } from '../client';
import { insertRow, openTestDb } from '../__fixtures__/node-sqlite';

const AT = '2026-12-29T00:00:00.000Z';
let expo: SQLiteDatabase;
let db: LocalDb;
beforeEach(() => {
  expo = openTestDb();
  db = initLocalDb(expo);
  for (const [id, name] of [
    ['b', 'Bravo'],
    ['a', 'Alpha'],
  ]) {
    insertRow(expo, 'catalog_services', {
      ...{ id, name, category: 'music', usage_measurable: 'partial', regions: '["CA"]' },
      fetched_at: AT,
    });
  }
});

const plan = (id: string, o: Record<string, unknown> = {}) =>
  insertRow(expo, 'catalog_plans', {
    ...{ id, service_id: 'a', name: id, region: 'CA', currency: 'CAD', amount_cents: 999 },
    ...{ cycle: 'monthly', tier_rank: 1, last_verified_at: '2026-12-01', fetched_at: AT, ...o },
  });

test('listCatalogServices returns only the search fields, by name', () => {
  expect(listCatalogServices(db)).toEqual([
    { id: 'a', name: 'Alpha', category: 'music', regions: ['CA'] },
    { id: 'b', name: 'Bravo', category: 'music', regions: ['CA'] },
  ]);
});

test('listServicePlans: active plans of the service and region by tier, cycle, id', () => {
  expect(listServicePlans(db, 'a', 'CA')).toEqual([]);
  plan('top', { tier_rank: 2 });
  plan('a-year', { cycle: 'yearly' });
  plan('z');
  plan('m');
  plan('old', { active: 0 });
  plan('us', { region: 'US', currency: 'USD' });
  plan('other', { service_id: 'b' });
  expect(listServicePlans(db, 'a', 'CA').map((p) => p.id)).toEqual(['m', 'z', 'a-year', 'top']);
});
