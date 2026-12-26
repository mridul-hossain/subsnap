// Edge cases on top of subscriptions.test.ts: billing anchors, the default `now`, long write runs, error
// messages, statuses, owner_id, every editable field and no console output.
import type { SQLiteDatabase } from 'expo-sqlite';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { initLocalDb, type LocalDb } from '../client';
import {
  createSubscription,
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
const OWNER = '0b5e5a2c-6f1d-4c7e-9a43-2d1f0e8b7c6a';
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
const errorOf = (write: () => unknown) => {
  try {
    write();
  } catch (e) {
    return (e as Error).message;
  }
  throw new Error('expected the write to fail');
};

describe('billing anchor', () => {
  test('any renewal edit, earlier or later, moves the anchor to the new date', () => {
    const { id } = createSubscription(db, input, NOW);
    expect(updateSubscription(db, id, { nextRenewal: '2025-12-15' }, LATER)).toMatchObject({
      billingAnchor: '2025-12-15',
      nextRenewal: '2025-12-15',
    });
    expect(updateSubscription(db, id, { nextRenewal: '2026-03-15' }, LATER)).toMatchObject({
      billingAnchor: '2026-03-15',
      nextRenewal: '2026-03-15',
    });
  });

  test('the moved anchor is stored, also with an explicit undefined anchor', () => {
    const { id } = createSubscription(db, input, NOW);
    updateSubscription(db, id, { billingAnchor: undefined, nextRenewal: '2026-01-15' }, LATER);
    expect(listSubscriptions(db)[0]).toMatchObject({
      billingAnchor: '2026-01-15',
      nextRenewal: '2026-01-15',
    });
  });

  // A form that sends every field back must not re-anchor a month-end plan on each save.
  test('resending the unchanged renewal date keeps the anchor', () => {
    const { id } = createSubscription(db, input, NOW);
    const row = updateSubscription(
      db,
      id,
      { nextRenewal: input.nextRenewal, amountCents: 5 },
      LATER,
    );
    expect(row).toMatchObject({ billingAnchor: input.billingAnchor, amountCents: 5 });
  });

  test.each<[string, Partial<SubscriptionInput>, string, string]>([
    [
      'earlier than a later renewal',
      { billingAnchor: '2026-06-30', nextRenewal: '2027-03-31' },
      '2026-06-30',
      '2027-03-31',
    ],
    [
      'equal to an earlier renewal',
      { billingAnchor: '2025-11-30', nextRenewal: '2025-11-30' },
      '2025-11-30',
      '2025-11-30',
    ],
    [
      'with the renewal resent unchanged',
      { billingAnchor: '2026-12-31', nextRenewal: input.nextRenewal },
      '2026-12-31',
      input.nextRenewal,
    ],
    ['alone, renewal untouched', { billingAnchor: '2026-02-28' }, '2026-02-28', input.nextRenewal],
  ])('an explicit anchor %s wins and is stored as given', (_, patch, anchor, renewal) => {
    const { id } = createSubscription(db, input, NOW);
    expect(updateSubscription(db, id, patch, LATER)).toMatchObject({
      billingAnchor: anchor,
      nextRenewal: renewal,
    });
    expect(listSubscriptions(db)[0]).toMatchObject({ billingAnchor: anchor, nextRenewal: renewal });
    expect(queue().map((q) => q.op)).toEqual(['upsert', 'upsert']);
  });

  // Risk for S2-6 (not a bug by the rule "an explicit anchor wins"): a form that sends the stored anchor back
  // with a new renewal keeps the old anchor, and fails the CHECK when the renewal moves before it.
  test('resending the stored anchor with a new renewal keeps the old anchor', () => {
    const row = createSubscription(db, input, NOW);
    expect(
      updateSubscription(
        db,
        row.id,
        { billingAnchor: row.billingAnchor, nextRenewal: '2027-02-28' },
        LATER,
      ),
    ).toMatchObject({ billingAnchor: input.billingAnchor, nextRenewal: '2027-02-28' });
    expect(() =>
      updateSubscription(
        db,
        row.id,
        { billingAnchor: row.billingAnchor, nextRenewal: '2025-12-31' },
        LATER,
      ),
    ).toThrow(/CHECK constraint failed/);
  });

  test('re-anchoring compares with the stored renewal, so a second identical edit keeps the new anchor', () => {
    const { id } = createSubscription(db, input, NOW);
    updateSubscription(db, id, { nextRenewal: '2027-02-28' }, LATER);
    updateSubscription(db, id, { billingAnchor: '2027-01-31' }, LATER);
    expect(updateSubscription(db, id, { nextRenewal: '2027-02-28' }, LATER)).toMatchObject({
      billingAnchor: '2027-01-31',
      nextRenewal: '2027-02-28',
    });
  });

  test('a renewal edit on a soft-deleted row changes nothing', () => {
    const { id } = createSubscription(db, input, NOW);
    softDeleteSubscription(db, id, NOW);
    expect(updateSubscription(db, id, { nextRenewal: '2027-05-01' }, LATER)).toBeUndefined();
    expect(expo.getFirstSync('SELECT billing_anchor, next_renewal FROM subscriptions')).toEqual({
      billing_anchor: input.billingAnchor,
      next_renewal: input.nextRenewal,
    });
  });
});

// drizzle's DrizzleQueryError puts the params in its message; the sync expo-sqlite path must not wrap.
test.each<[string, Partial<SubscriptionInput>]>([
  ['a CHECK', { currency: 'EUR' as 'CAD' }],
  ['a STRICT type', { amountCents: 4242.5 }],
  ['the anchor CHECK', { billingAnchor: '2027-02-01', nextRenewal: '2027-01-15' }],
])('%s failure on create or update carries no row values and changes nothing', (_, bad) => {
  const secret = { customName: 'Zephyr Private Gym', amountCents: 424242 };
  const created = errorOf(() => createSubscription(db, { ...input, ...secret, ...bad }, NOW));
  const row = createSubscription(db, { ...input, ...secret }, NOW);
  const updated = errorOf(() => updateSubscription(db, row.id, { ...secret, ...bad }, LATER));
  for (const message of [created, updated]) {
    expect(message).toMatch(/constraint failed|cannot store/);
    expect(message).not.toMatch(/Zephyr|Private Gym|4242|2026-|2027-|Failed query|params/);
  }
  expect(listSubscriptions(db)).toEqual([row]);
  expect(queue()).toHaveLength(1);
});

test('the default `now` is the current time for create, update and delete', () => {
  jest.useFakeTimers({ now: NOW });
  try {
    const { id, createdAt } = createSubscription(db, input);
    expect(createdAt).toBe(NOW.toISOString());
    jest.setSystemTime(LATER);
    expect(updateSubscription(db, id, { amountCents: 1 })?.updatedAt).toBe(LATER.toISOString());
    const DONE = new Date('2026-12-27T00:00:00.000Z');
    jest.setSystemTime(DONE);
    expect(softDeleteSubscription(db, id)).toBe(true);
    expect(queue().map((q) => q.queued_at)).toEqual([NOW, LATER, DONE].map((d) => d.toISOString()));
  } finally {
    jest.useRealTimers();
  }
});

test('the queue keeps call order over 200 mixed writes, with unique device ids', () => {
  const expected: [string, string][] = [];
  const ids: string[] = [];
  for (let i = 0; i < 200; i++) {
    const { id } = createSubscription(db, { ...input, amountCents: i }, NOW);
    ids.push(id);
    expected.push([id, 'upsert']);
    if (i % 3 === 0 && i > 0) {
      // Rows with (i - 1) % 5 === 0 are soft-deleted already: the update is a no-op, nothing is queued.
      const deleted = (i - 1) % 5 === 0;
      expect(updateSubscription(db, ids[i - 1]!, { amountCents: 1 }, LATER) === undefined).toBe(
        deleted,
      );
      if (!deleted) expected.push([ids[i - 1]!, 'upsert']);
    }
    if (i % 5 === 0) {
      softDeleteSubscription(db, id, LATER);
      expected.push([id, 'delete']);
    }
  }
  expect(new Set(ids).size).toBe(200);
  expect(queue().map((q) => [q.row_id, q.op])).toEqual(expected);
  expect(listSubscriptions(db)).toHaveLength(200 - 40);
});

test('the list follows status edits and only soft delete removes a row', () => {
  const a = createSubscription(db, { ...input, nextRenewal: '2027-02-01' }, NOW);
  const b = createSubscription(
    db,
    { ...input, status: 'cancelled', nextRenewal: '2027-02-01' },
    NOW,
  );
  const c = createSubscription(db, { ...input, status: 'paused', nextRenewal: '2027-01-01' }, NOW);
  updateSubscription(db, a.id, { status: 'paused' }, LATER);
  updateSubscription(db, c.id, { status: 'cancelled' }, LATER);
  const ab = [a.id, b.id].sort();
  expect(listSubscriptions(db).map((s) => [s.id, s.status])).toEqual([
    [c.id, 'cancelled'],
    ...ab.map((id) => [id, id === a.id ? 'paused' : 'cancelled']),
  ]);
  softDeleteSubscription(db, b.id, LATER);
  softDeleteSubscription(db, c.id, LATER);
  expect(listSubscriptions(db).map((s) => s.id)).toEqual([a.id]);
  expect(expo.getFirstSync('SELECT count(*) AS n FROM subscriptions')).toEqual({ n: 3 });
});

// owner_id is written with SQL here: only S2-8's approved step may set it. Its CHECK is tested in migrations.
test('create and update can neither set nor clear owner_id, and list reads it back', () => {
  const mine = createSubscription(db, input, NOW);
  // @ts-expect-error ownerId is not part of SubscriptionInput
  const none = createSubscription(db, { ...input, ownerId: OWNER, nextRenewal: '2027-06-01' }, NOW);
  expect(none.ownerId).toBeNull();
  expo
    .prepareSync('UPDATE subscriptions SET owner_id = ? WHERE id = ?')
    .executeSync([OWNER, mine.id]);
  expect(listSubscriptions(db).map((s) => s.ownerId)).toEqual([OWNER, null]);
  // @ts-expect-error ownerId is not part of the patch type
  expect(updateSubscription(db, none.id, { ownerId: OWNER }, LATER)?.ownerId).toBeNull();
  // @ts-expect-error ownerId is not part of the patch type
  expect(updateSubscription(db, mine.id, { ownerId: null }, LATER)?.ownerId).toBe(OWNER);
  const wider = { amountCents: 1, ownerId: null };
  expect(updateSubscription(db, mine.id, wider, LATER)).toMatchObject({
    amountCents: 1,
    ownerId: OWNER,
  });
  expect(expo.getAllSync('SELECT owner_id FROM subscriptions ORDER BY next_renewal')).toEqual([
    { owner_id: OWNER },
    { owner_id: null },
  ]);
  expect(queue().map((q) => q.op)).toEqual(['upsert', 'upsert', 'upsert', 'upsert', 'upsert']);
});

// Required<> makes this list every editable field, so a field added to or dropped from the allowlist shows here.
// Also round-trips the JSON and boolean columns through the list.
test('every editable field is written by create and by update', () => {
  const first: Required<SubscriptionInput> = {
    serviceId: 'svc',
    planId: 'plan',
    customName: 'Gym',
    amountCents: 999,
    currency: 'USD',
    cycle: 'custom',
    cycleDays: 30,
    billingAnchor: '2026-01-31',
    nextRenewal: '2027-01-31',
    isTrial: true,
    trialEnds: '2027-01-08',
    status: 'paused',
    usageStatus: 'weekly',
    valueRating: 4,
    needs: { hd: true },
    essential: true,
    includedVia: 'bundle',
    reminderDays: [1, 7],
    source: 'ocr',
  };
  const second: Required<SubscriptionInput> = {
    serviceId: null,
    planId: null,
    customName: 'Pool',
    amountCents: 1,
    currency: 'CAD',
    cycle: 'yearly',
    cycleDays: null,
    billingAnchor: '2026-02-28',
    nextRenewal: '2027-02-28',
    isTrial: false,
    trialEnds: null,
    status: 'cancelled',
    usageStatus: 'never',
    valueRating: null,
    needs: null,
    essential: false,
    includedVia: null,
    reminderDays: [],
    source: 'csv',
  };
  const { id } = createSubscription(db, first, NOW);
  expect(listSubscriptions(db)[0]).toMatchObject(first);
  expect(updateSubscription(db, id, second, LATER)).toMatchObject(second);
  expect(listSubscriptions(db)[0]).toMatchObject(second);
});

// Rows carry names and amounts: nothing in the local db layer may print them.
test('no console calls anywhere in src/state/db', () => {
  const root = join(__dirname, '..');
  const files = (readdirSync(root, { recursive: true }) as string[]).filter((f) =>
    /\.tsx?$/.test(f),
  );
  expect(files).toEqual(expect.arrayContaining(['subscriptions.ts', 'client.ts', 'migrations.ts']));
  const offenders = files.filter((f) =>
    /\bconsole\s*[.[]/.test(readFileSync(join(root, f), 'utf8')),
  );
  expect(offenders).toEqual([]);
});
