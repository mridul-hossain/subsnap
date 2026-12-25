import type { SQLiteDatabase } from 'expo-sqlite';

import { getLocalDb, initLocalDb, type LocalDb } from '../client';
import {
  createSubscription,
  listActiveSubscriptions,
  softDeleteSubscription,
  updateSubscription,
  type SubscriptionInput,
} from '../subscriptions';
import { openTestDb } from '../__fixtures__/node-sqlite';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));
jest.mock('expo-sqlite', () => ({
  openDatabaseSync: jest.fn(() => jest.requireActual('../__fixtures__/node-sqlite').openTestDb()),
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
const failQueueWrites = () =>
  expo.execSync(
    "CREATE TRIGGER fail BEFORE INSERT ON sync_queue BEGIN SELECT RAISE(ABORT, 'queue down'); END;",
  );

describe('createSubscription', () => {
  test('stores the row with a device UUID and defaults, and queues an upsert', () => {
    const row = createSubscription(db, input, NOW);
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
    });
    expect(queue()).toEqual([{ row_id: row.id, op: 'upsert', queued_at: NOW.toISOString() }]);
  });

  test('round-trips JSON and boolean columns', () => {
    const row = createSubscription(
      db,
      { ...input, reminderDays: [1, 7], needs: { people: 2 }, isTrial: true },
      NOW,
    );
    expect(listActiveSubscriptions(db)).toEqual([row]);
    expect(row).toMatchObject({ reminderDays: [1, 7], needs: { people: 2 }, isTrial: true });
  });

  test('a rejected row queues nothing', () => {
    expect(() => createSubscription(db, { ...input, currency: 'EUR' as 'CAD' }, NOW)).toThrow();
    expect(queue()).toEqual([]);
  });

  test('rolls back the row when the queue write fails', () => {
    failQueueWrites();
    expect(() => createSubscription(db, input, NOW)).toThrow('queue down');
    expect(listActiveSubscriptions(db)).toEqual([]);
  });
});

describe('updateSubscription', () => {
  test('applies the patch, bumps updated_at and queues an upsert', () => {
    const { id } = createSubscription(db, input, NOW);
    const row = updateSubscription(db, id, { amountCents: 2999, status: 'paused' }, LATER);
    expect(row).toMatchObject({
      amountCents: 2999,
      status: 'paused',
      createdAt: NOW.toISOString(),
    });
    expect(row?.updatedAt).toBe(LATER.toISOString());
    expect(queue().map((q) => q.op)).toEqual(['upsert', 'upsert']);
  });

  test('moving the renewal before the anchor moves the anchor too', () => {
    const { id } = createSubscription(db, input, NOW);
    expect(updateSubscription(db, id, { nextRenewal: '2025-12-15' }, LATER)).toMatchObject({
      billingAnchor: '2025-12-15',
      nextRenewal: '2025-12-15',
    });
    expect(updateSubscription(db, id, { nextRenewal: '2026-03-15' }, LATER)?.billingAnchor).toBe(
      '2025-12-15',
    );
  });

  test('an explicit anchor wins', () => {
    const { id } = createSubscription(db, input, NOW);
    const row = updateSubscription(
      db,
      id,
      { billingAnchor: '2026-12-01', nextRenewal: '2027-01-01' },
      LATER,
    );
    expect(row).toMatchObject({ billingAnchor: '2026-12-01', nextRenewal: '2027-01-01' });
  });

  test('returns undefined and queues nothing for a missing or deleted row', () => {
    const { id } = createSubscription(db, input, NOW);
    softDeleteSubscription(db, id, NOW);
    expect(updateSubscription(db, id, { amountCents: 1 }, LATER)).toBeUndefined();
    expect(updateSubscription(db, 'missing', { amountCents: 1 }, LATER)).toBeUndefined();
    expect(queue()).toHaveLength(2);
  });

  test('rolls back the change when the queue write fails', () => {
    const { id } = createSubscription(db, input, NOW);
    failQueueWrites();
    expect(() => updateSubscription(db, id, { amountCents: 1 }, LATER)).toThrow('queue down');
    expect(listActiveSubscriptions(db)[0]?.amountCents).toBe(input.amountCents);
  });
});

describe('softDeleteSubscription', () => {
  test('hides the row from the list, keeps it for sync and queues a delete once', () => {
    const { id } = createSubscription(db, input, NOW);
    expect(softDeleteSubscription(db, id, LATER)).toBe(true);
    expect(softDeleteSubscription(db, id, LATER)).toBe(false);
    expect(listActiveSubscriptions(db)).toEqual([]);
    expect(expo.getFirstSync('SELECT deleted_at, updated_at FROM subscriptions')).toEqual({
      deleted_at: LATER.toISOString(),
      updated_at: LATER.toISOString(),
    });
    expect(queue().map((q) => q.op)).toEqual(['upsert', 'delete']);
  });

  test('rolls back the delete when the queue write fails', () => {
    const { id } = createSubscription(db, input, NOW);
    failQueueWrites();
    expect(() => softDeleteSubscription(db, id, LATER)).toThrow('queue down');
    expect(listActiveSubscriptions(db)).toHaveLength(1);
  });
});

test('listActiveSubscriptions orders by next renewal', () => {
  const late = createSubscription(db, { ...input, nextRenewal: '2027-03-01' }, NOW);
  const soon = createSubscription(db, { ...input, nextRenewal: '2027-02-01' }, NOW);
  expect(listActiveSubscriptions(db).map((s) => s.id)).toEqual([soon.id, late.id]);
});

test('getLocalDb opens and migrates one database, with no network or account', () => {
  const { openDatabaseSync } = jest.requireMock('expo-sqlite');
  const local = getLocalDb();
  expect(getLocalDb()).toBe(local);
  expect(openDatabaseSync).toHaveBeenCalledTimes(1);
  expect(listActiveSubscriptions(local)).toEqual([]);
});
