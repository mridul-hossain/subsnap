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
