import { getTableConfig } from 'drizzle-orm/sqlite-core';

import { openTestDb } from '../__fixtures__/node-sqlite';
import { migrate } from '../migrations';
import { catalogPlans, catalogServices, subscriptions, syncQueue } from '../schema';

const db = openTestDb();
migrate(db);

test.each([
  ['subscriptions', subscriptions],
  ['catalog_services', catalogServices],
  ['catalog_plans', catalogPlans],
  ['sync_queue', syncQueue],
])('drizzle schema matches the %s columns', (table, drizzleTable) => {
  const sqlCols = db.getAllSync<{ name: string }>(`PRAGMA table_info(${table})`).map((c) => c.name);
  expect(getTableConfig(drizzleTable).columns.map((c) => c.name)).toEqual(sqlCols);
});

test('drizzle and SQL agree on the catalog_plans foreign key', () => {
  const [fk] = getTableConfig(catalogPlans).foreignKeys;
  const ref = fk!.reference();
  expect([
    ref.columns[0]?.name,
    getTableConfig(ref.foreignTable).name,
    ref.foreignColumns[0]?.name,
  ]).toEqual(['service_id', 'catalog_services', 'id']);
  expect(db.getAllSync('PRAGMA foreign_key_list(catalog_plans)')).toEqual([
    expect.objectContaining({
      table: 'catalog_services',
      from: 'service_id',
      to: 'id',
      on_delete: 'CASCADE',
    }),
  ]);
});
