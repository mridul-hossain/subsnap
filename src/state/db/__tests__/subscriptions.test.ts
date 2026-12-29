// Core paths: create, update, soft delete, list, the sync_queue transaction and the editable-field allowlist.
// Anchors, errors, statuses and owner_id edge cases: subscriptions.edge.test.ts; getLocalDb: client.test.ts.
import type { SQLiteDatabase } from 'expo-sqlite';

import { initLocalDb, type LocalDb } from '../client';
import {
  createSubscription,
  getSubscription,
  listSubscriptions,
  softDeleteSubscription,
  updateSubscription,
  type SubscriptionInput,
} from '../subscriptions';
import { openTestDb } from '../__fixtures__/node-sqlite';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const NOW = new Date('2026-12-25T12:00:00.000Z');
const LATER = new Date('2026-12-26T08:30:00.000Z');
const input: SubscriptionInput = {
  customName: 'Gym',
  amountCents: 2599,
  currency: 'CAD',
  cycle: 'monthly',
  billingAnchor: '2026-01-31',
  nextRenewal: '2027-01-31',
};
// Code-set columns in a wider object (a cast here; any non-literal object in the app) must be ignored.
const OLD = '2000-01-01T00:00:00.000Z';
const OWNER = '0b5e5a2c-6f1d-4c7e-9a43-2d1f0e8b7c6a';
const codeSet = { id: 'evil', createdAt: OLD, updatedAt: OLD, deletedAt: OLD, ownerId: OWNER };

let expo: SQLiteDatabase;
let db: LocalDb;
beforeEach(() => {
  expo = openTestDb();
  db = initLocalDb(expo);
});

const queue = () =>
  expo.getAllSync<{ row_id: string; op: string; queued_at: string }>(
    'SELECT row_id, op, queued_at FROM sync_queue ORDER BY id',
  );

test('create stores the input with defaults and a device UUID, ignores code-set columns, queues', () => {
  const row = createSubscription(db, { ...input, ...codeSet } as SubscriptionInput, NOW);
  expect(row.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  expect(row).toMatchObject({
    ...input,
    isTrial: false,
    essential: false,
    status: 'active',
    usageStatus: 'unknown',
    reminderDays: [3],
    source: 'manual',
    createdAt: NOW.toISOString(),
    updatedAt: NOW.toISOString(),
    deletedAt: null,
    ownerId: null,
  });
  expect(listSubscriptions(db)).toEqual([row]);
  expect(queue()).toEqual([{ row_id: row.id, op: 'upsert', queued_at: NOW.toISOString() }]);
});

test('update applies only editable fields, bumps updated_at and queues an upsert', () => {
  const row = createSubscription(db, input, NOW);
  const other = createSubscription(db, { ...input, nextRenewal: '2027-06-01' }, NOW);
  const patch = { amountCents: 1, status: 'paused', ...codeSet } as Partial<SubscriptionInput>;
  const updated = { ...row, amountCents: 1, status: 'paused', updatedAt: LATER.toISOString() };
  expect(updateSubscription(db, row.id, patch, LATER)).toEqual(updated);
  expect(listSubscriptions(db)).toEqual([updated, other]);
  expect(expo.getAllSync("SELECT id FROM subscriptions WHERE id = 'evil'")).toEqual([]);
  expect(queue().map((q) => [q.row_id, q.op, q.queued_at])).toEqual([
    [row.id, 'upsert', NOW.toISOString()],
    [other.id, 'upsert', NOW.toISOString()],
    [row.id, 'upsert', LATER.toISOString()],
  ]);
});

test('update returns undefined and queues nothing for a missing or deleted row', () => {
  const { id } = createSubscription(db, input, NOW);
  softDeleteSubscription(db, id, NOW);
  expect(updateSubscription(db, id, { amountCents: 1 }, LATER)).toBeUndefined();
  expect(updateSubscription(db, 'missing', { amountCents: 1 }, LATER)).toBeUndefined();
  expect(queue()).toHaveLength(2);
});

test('soft delete hides the row from the list, keeps it for sync and queues a delete once', () => {
  const { id } = createSubscription(db, input, NOW);
  expect(softDeleteSubscription(db, id, LATER)).toBe(true);
  expect(softDeleteSubscription(db, id, LATER)).toBe(false);
  expect(listSubscriptions(db)).toEqual([]);
  expect(expo.getFirstSync('SELECT deleted_at, updated_at FROM subscriptions')).toEqual({
    deleted_at: LATER.toISOString(),
    updated_at: LATER.toISOString(),
  });
  expect(queue().map((q) => [q.op, q.queued_at])).toEqual([
    ['upsert', NOW.toISOString()],
    ['delete', LATER.toISOString()],
  ]);
});

test.each<[string, (id: string) => unknown]>([
  ['create', () => createSubscription(db, { ...input, amountCents: 1 }, LATER)],
  ['update', (id) => updateSubscription(db, id, { amountCents: 1 }, LATER)],
  ['soft delete', (id) => softDeleteSubscription(db, id, LATER)],
])('%s rolls back when the queue write fails', (_, write) => {
  const row = createSubscription(db, input, NOW);
  expo.execSync(
    "CREATE TRIGGER fail BEFORE INSERT ON sync_queue BEGIN SELECT RAISE(ABORT, 'queue down'); END;",
  );
  expect(() => write(row.id)).toThrow('queue down');
  expect(listSubscriptions(db)).toEqual([row]);
  expect(queue()).toHaveLength(1);
});

test('the list orders by next renewal, then by id', () => {
  const late = createSubscription(db, { ...input, nextRenewal: '2027-03-01' }, NOW);
  // 20 random ids on one date: inserting them already in id order by chance is about 1 in 20!.
  const ids = Array.from({ length: 20 }, () => createSubscription(db, input, NOW).id);
  expect(listSubscriptions(db).map((s) => s.id)).toEqual([...ids.sort(), late.id]);
});

test('getSubscription returns the live row, or undefined when it is missing or deleted', () => {
  const row = createSubscription(db, input, NOW);
  createSubscription(db, input, NOW);
  expect(getSubscription(db, row.id)).toEqual(row);
  expect(getSubscription(db, 'missing')).toBeUndefined();
  softDeleteSubscription(db, row.id, LATER);
  expect(getSubscription(db, row.id)).toBeUndefined();
});

describe('billing_anchor when the cycle changes (stored: anchor 2026-01-31, renewal 2027-01-31)', () => {
  const custom = { cycle: 'custom', cycleDays: 30 } as const;
  const leftover = { cycleDays: 30 }; // on a monthly row
  it.each<[string, Partial<SubscriptionInput>, Partial<SubscriptionInput>, string]>([
    ['monthly to weekly', {}, { cycle: 'weekly', cycleDays: null }, '2027-01-31'],
    ['custom 30 to 45 days', custom, { cycle: 'custom', cycleDays: 45 }, '2027-01-31'],
    ['custom days alone', custom, { cycleDays: 45 }, '2027-01-31'],
    ['custom to monthly', custom, { cycle: 'monthly', cycleDays: null }, '2027-01-31'],
    ['the same cycle resent', {}, { cycle: 'monthly', cycleDays: null }, '2026-01-31'],
    ['the same custom days resent', custom, { ...custom, amountCents: 1 }, '2026-01-31'],
    ['custom resent without days', custom, { cycle: 'custom', amountCents: 1 }, '2026-01-31'],
    ['leftover days, patch without days', leftover, { cycle: 'monthly' }, '2026-01-31'],
    ['leftover days cleared', leftover, { cycle: 'monthly', cycleDays: null }, '2026-01-31'],
    ['leftover days, now custom', leftover, { cycle: 'custom' }, '2027-01-31'],
    ['cycle and renewal', {}, { cycle: 'weekly', nextRenewal: '2027-02-10' }, '2027-02-10'],
    ['same renewal, new cycle', {}, { cycle: 'yearly', nextRenewal: '2027-01-31' }, '2027-01-31'],
    ['explicit anchor', {}, { cycle: 'weekly', billingAnchor: '2026-06-30' }, '2026-06-30'],
  ])('%s', (_name, stored, patch, anchor) => {
    const row = createSubscription(db, { ...input, ...stored }, NOW);
    expect(updateSubscription(db, row.id, patch, LATER)).toMatchObject({
      ...patch,
      billingAnchor: anchor,
    });
  });
});
