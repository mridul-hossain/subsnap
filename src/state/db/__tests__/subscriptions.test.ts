import type { SQLiteDatabase } from 'expo-sqlite';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { getLocalDb, initLocalDb, type LocalDb } from '../client';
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
    expect(listSubscriptions(db)).toEqual([row]);
    expect(row).toMatchObject({ reminderDays: [1, 7], needs: { people: 2 }, isTrial: true });
  });

  test('a rejected row queues nothing', () => {
    expect(() => createSubscription(db, { ...input, currency: 'EUR' as 'CAD' }, NOW)).toThrow();
    expect(queue()).toEqual([]);
  });

  test('rolls back the row when the queue write fails', () => {
    failQueueWrites();
    expect(() => createSubscription(db, input, NOW)).toThrow('queue down');
    expect(listSubscriptions(db)).toEqual([]);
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

  test('a later renewal moves the anchor on a fresh row too', () => {
    const { id } = createSubscription(db, input, NOW);
    expect(updateSubscription(db, id, { nextRenewal: '2027-02-28' }, LATER)?.billingAnchor).toBe(
      '2027-02-28',
    );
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
    expect(listSubscriptions(db)[0]?.amountCents).toBe(input.amountCents);
  });
});

describe('softDeleteSubscription', () => {
  test('hides the row from the list, keeps it for sync and queues a delete once', () => {
    const { id } = createSubscription(db, input, NOW);
    expect(softDeleteSubscription(db, id, LATER)).toBe(true);
    expect(softDeleteSubscription(db, id, LATER)).toBe(false);
    expect(listSubscriptions(db)).toEqual([]);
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
    expect(listSubscriptions(db)).toHaveLength(1);
  });
});

test('listSubscriptions orders by next renewal', () => {
  const late = createSubscription(db, { ...input, nextRenewal: '2027-03-01' }, NOW);
  const soon = createSubscription(db, { ...input, nextRenewal: '2027-02-01' }, NOW);
  expect(listSubscriptions(db).map((s) => s.id)).toEqual([soon.id, late.id]);
});

test('listSubscriptions breaks equal renewal dates by id', () => {
  // 20 random ids: inserting them already in id order by chance is about 1 in 20!.
  const ids = Array.from({ length: 20 }, () => createSubscription(db, input, NOW).id);
  expect(listSubscriptions(db).map((s) => s.id)).toEqual([...ids].sort());
});

test('create stores owner_id NULL, even when the input carries one', () => {
  const owner = '0b5e5a2c-6f1d-4c7e-9a43-2d1f0e8b7c6a';
  expect(createSubscription(db, input, NOW).ownerId).toBeNull();
  // @ts-expect-error ownerId is not part of SubscriptionInput
  expect(createSubscription(db, { ...input, ownerId: owner }, NOW).ownerId).toBeNull();
  const wider = { ...input, ownerId: owner };
  expect(createSubscription(db, wider, NOW).ownerId).toBeNull();
  expect(expo.getAllSync('SELECT owner_id FROM subscriptions')).toEqual([
    { owner_id: null },
    { owner_id: null },
    { owner_id: null },
  ]);
});

test('getLocalDb opens and migrates one database, with no network or account', () => {
  const { openDatabaseSync } = jest.requireMock('expo-sqlite');
  const local = getLocalDb();
  expect(getLocalDb()).toBe(local);
  expect(openDatabaseSync).toHaveBeenCalledTimes(1);
  expect(listSubscriptions(local)).toEqual([]);
});

describe('tester: defaults, ordering and isolation', () => {
  afterEach(() => jest.useRealTimers());

  test('the default `now` is the current time for create, update and delete', () => {
    jest.useFakeTimers({ now: NOW });
    const { id, createdAt } = createSubscription(db, input);
    expect(createdAt).toBe(NOW.toISOString());
    jest.setSystemTime(LATER);
    expect(updateSubscription(db, id, { amountCents: 1 })?.updatedAt).toBe(LATER.toISOString());
    const DONE = new Date('2026-12-27T00:00:00.000Z');
    jest.setSystemTime(DONE);
    expect(softDeleteSubscription(db, id)).toBe(true);
    expect(queue().map((q) => q.queued_at)).toEqual([NOW, LATER, DONE].map((d) => d.toISOString()));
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

  test('a CHECK failure on update leaves the row and the queue unchanged', () => {
    const row = createSubscription(db, input, NOW);
    expect(() => updateSubscription(db, row.id, { currency: 'EUR' as 'CAD' }, LATER)).toThrow(
      /CHECK constraint failed/,
    );
    expect(() => updateSubscription(db, row.id, { billingAnchor: '2027-02-01' }, LATER)).toThrow(
      /CHECK constraint failed/,
    );
    expect(listSubscriptions(db)).toEqual([row]);
    expect(queue()).toHaveLength(1);
  });

  // drizzle's DrizzleQueryError puts the params in its message; the sync expo-sqlite path must not wrap.
  test('create and update errors carry no row values', () => {
    const messageOf = (write: () => unknown) => {
      try {
        write();
      } catch (e) {
        return (e as Error).message;
      }
      throw new Error('expected the write to fail');
    };
    const created = messageOf(() =>
      createSubscription(
        db,
        { ...input, customName: 'Private Gym', amountCents: 4242, currency: 'EUR' as 'CAD' },
        NOW,
      ),
    );
    const { id } = createSubscription(db, input, NOW);
    const updated = messageOf(() =>
      updateSubscription(db, id, { customName: 'Private Gym', amountCents: 4242.5 }, LATER),
    );
    for (const message of [created, updated]) {
      expect(message).toMatch(/constraint failed|cannot store/);
      expect(message).not.toMatch(/Private Gym|4242|Failed query|params/);
    }
  });

  test('the moved anchor is stored, also with an explicit undefined anchor', () => {
    const { id } = createSubscription(db, input, NOW);
    updateSubscription(db, id, { billingAnchor: undefined, nextRenewal: '2026-01-15' }, LATER);
    expect(listSubscriptions(db)[0]).toMatchObject({
      billingAnchor: '2026-01-15',
      nextRenewal: '2026-01-15',
    });
    updateSubscription(db, id, { nextRenewal: '2026-01-15', amountCents: 5 }, LATER);
    expect(listSubscriptions(db)[0]?.billingAnchor).toBe('2026-01-15');
  });

  test('a patch without a renewal keeps the anchor', () => {
    const { id } = createSubscription(db, input, NOW);
    expect(updateSubscription(db, id, { cycle: 'yearly' }, LATER)?.billingAnchor).toBe(
      input.billingAnchor,
    );
  });

  test('the list keeps paused and cancelled rows and drops only soft-deleted ones', () => {
    const paused = createSubscription(db, {
      ...input,
      status: 'paused',
      nextRenewal: '2027-02-01',
    });
    const gone = createSubscription(db, { ...input, nextRenewal: '2027-01-15' }, NOW);
    const cancelled = createSubscription(
      db,
      { ...input, status: 'cancelled', nextRenewal: '2027-03-01' },
      NOW,
    );
    softDeleteSubscription(db, gone.id, LATER);
    expect(listSubscriptions(db).map((s) => s.id)).toEqual([paused.id, cancelled.id]);
    expect(expo.getFirstSync('SELECT count(*) AS n FROM subscriptions')).toEqual({ n: 3 });
  });

  test('initLocalDb turns on foreign keys and WAL, and reopening keeps the data', () => {
    const fresh = openTestDb();
    fresh.execSync('PRAGMA foreign_keys = OFF'); // node:sqlite defaults to ON, a device to OFF
    const exec = jest.spyOn(fresh, 'execSync');
    const first = initLocalDb(fresh);
    expect(exec).toHaveBeenCalledWith(expect.stringMatching(/PRAGMA journal_mode = WAL/));
    expect(fresh.getFirstSync('PRAGMA foreign_keys')).toEqual({ foreign_keys: 1 });
    const { id } = createSubscription(first, input, NOW);
    expect(listSubscriptions(initLocalDb(fresh)).map((s) => s.id)).toEqual([id]);
  });

  // Fresh module registry, so the count does not depend on the earlier getLocalDb test. The mock function is
  // shared across registries: clear its calls afterwards too, or that test counts this open.
  test('getLocalDb opens subsnap.db once and keeps returning that instance', () => {
    const shared = jest.requireMock<{ openDatabaseSync: jest.Mock }>('expo-sqlite');
    const calls = shared.openDatabaseSync.mock.calls.length;
    jest.isolateModules(() => {
      const { openDatabaseSync } = jest.requireMock<{ openDatabaseSync: jest.Mock }>('expo-sqlite');
      const client = jest.requireActual<typeof import('../client')>('../client');
      openDatabaseSync.mockClear();
      const local = client.getLocalDb();
      expect(client.getLocalDb()).toBe(local);
      expect(client.getLocalDb()).toBe(local);
      expect(openDatabaseSync).toHaveBeenCalledTimes(1);
      expect(openDatabaseSync).toHaveBeenCalledWith('subsnap.db');
      expect(listSubscriptions(local)).toEqual([]);
    });
    shared.openDatabaseSync.mock.calls.splice(calls);
  });

  // Rows carry names and amounts: nothing in the local db layer may print them.
  test('no console calls anywhere in src/state/db', () => {
    const root = join(__dirname, '..');
    const files = (readdirSync(root, { recursive: true }) as string[]).filter((f) =>
      /\.tsx?$/.test(f),
    );
    expect(files).toEqual(
      expect.arrayContaining(['subscriptions.ts', 'client.ts', 'migrations.ts']),
    );
    const offenders = files.filter((f) =>
      /\bconsole\s*[.[]/.test(readFileSync(join(root, f), 'utf8')),
    );
    expect(offenders).toEqual([]);
  });
});

describe('tester: explicit anchors, newer database, statuses and owner id', () => {
  const OWNER = '0b5e5a2c-6f1d-4c7e-9a43-2d1f0e8b7c6a';
  const errorOf = (write: () => unknown) => {
    try {
      write();
    } catch (e) {
      return (e as Error).message;
    }
    throw new Error('expected the write to fail');
  };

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
  ])('an explicit anchor %s is stored as given', (_, patch, anchor, renewal) => {
    const { id } = createSubscription(db, input, NOW);
    expect(updateSubscription(db, id, patch, LATER)).toMatchObject({
      billingAnchor: anchor,
      nextRenewal: renewal,
    });
    expect(listSubscriptions(db)[0]).toMatchObject({ billingAnchor: anchor, nextRenewal: renewal });
    expect(queue().map((q) => q.op)).toEqual(['upsert', 'upsert']);
  });

  test('an explicit anchor after the changed renewal fails the CHECK and changes nothing', () => {
    const row = createSubscription(db, { ...input, customName: 'Private Gym' }, NOW);
    const message = errorOf(() =>
      updateSubscription(
        db,
        row.id,
        { billingAnchor: '2027-02-01', nextRenewal: '2027-01-15' },
        LATER,
      ),
    );
    expect(message).toMatch(/CHECK constraint failed/);
    expect(message).not.toMatch(/Private Gym|2027-0|2599|Failed query|params/);
    expect(listSubscriptions(db)).toEqual([row]);
    expect(queue()).toHaveLength(1);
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

  // Fresh registry as in the getLocalDb test above; the shared mock's calls are trimmed afterwards.
  test('getLocalDb surfaces the newer-database error, caches nothing and retries on the next call', () => {
    const shared = jest.requireMock<{ openDatabaseSync: jest.Mock }>('expo-sqlite');
    const calls = shared.openDatabaseSync.mock.calls.length;
    const newer = openTestDb();
    initLocalDb(newer);
    newer.execSync(
      "INSERT INTO subscriptions (id, custom_name, amount_cents, currency, cycle, billing_anchor, next_renewal, created_at, updated_at) VALUES ('keep', 'Private Gym', 4242, 'CAD', 'monthly', '2026-01-31', '2026-02-28', '2026-12-25T12:00:00.000Z', '2026-12-25T12:00:00.000Z')",
    );
    newer.execSync('PRAGMA user_version = 99');
    // Kept open (in memory, closing would drop it) so the data can be checked afterwards.
    const close = jest.spyOn(newer, 'closeSync').mockImplementation(() => {});
    jest.isolateModules(() => {
      const { openDatabaseSync } = jest.requireMock<{ openDatabaseSync: jest.Mock }>('expo-sqlite');
      const client = jest.requireActual<typeof import('../client')>('../client');
      openDatabaseSync.mockClear();
      openDatabaseSync.mockImplementationOnce(() => newer).mockImplementationOnce(() => newer);
      const message = errorOf(() => client.getLocalDb());
      expect(message).toMatch(/version 99.*newer app version/);
      expect(message).not.toMatch(/Private Gym|4242|keep/);
      expect(() => client.getLocalDb()).toThrow(/newer app version/);
      expect(openDatabaseSync).toHaveBeenCalledTimes(2);
      expect(openDatabaseSync).toHaveBeenNthCalledWith(2, 'subsnap.db');
    });
    shared.openDatabaseSync.mock.calls.splice(calls);
    expect(close).toHaveBeenCalledTimes(2);
    expect(newer.getFirstSync('PRAGMA user_version')).toEqual({ user_version: 99 });
    expect(newer.getAllSync('SELECT id FROM subscriptions')).toEqual([{ id: 'keep' }]);
  });

  test('initLocalDb throws on a newer database too', () => {
    const newer = openTestDb();
    newer.execSync('PRAGMA user_version = 2');
    expect(() => initLocalDb(newer)).toThrow(/newer app version/);
  });

  test('the list follows status edits and only soft delete removes a row', () => {
    const a = createSubscription(db, { ...input, nextRenewal: '2027-02-01' }, NOW);
    const b = createSubscription(
      db,
      { ...input, status: 'cancelled', nextRenewal: '2027-02-01' },
      NOW,
    );
    const c = createSubscription(
      db,
      { ...input, status: 'paused', nextRenewal: '2027-01-01' },
      NOW,
    );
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
  });

  // owner_id is written with SQL here: only S2-8's approved step may set it. Its CHECK is tested in migrations.
  test('update can neither set nor clear owner_id, and list reads it back', () => {
    const mine = createSubscription(db, input, NOW);
    const none = createSubscription(db, { ...input, nextRenewal: '2027-06-01' }, NOW);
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

  // Code-set columns from a wider object (a cast here; any non-literal object in the app) are ignored.
  const OLD = '2000-01-01T00:00:00.000Z';
  const codeSet = { id: 'evil', createdAt: OLD, updatedAt: OLD, deletedAt: OLD, ownerId: OWNER };

  test('create ignores id, timestamps, deleted_at and owner_id from a wider object', () => {
    const row = createSubscription(db, { ...input, ...codeSet } as SubscriptionInput, NOW);
    expect(row.id).not.toBe('evil');
    expect(row).toMatchObject({
      createdAt: NOW.toISOString(),
      updatedAt: NOW.toISOString(),
      deletedAt: null,
      ownerId: null,
    });
    expect(listSubscriptions(db)).toEqual([row]);
    expect(queue()).toEqual([{ row_id: row.id, op: 'upsert', queued_at: NOW.toISOString() }]);
  });

  test('update ignores id, timestamps, deleted_at and owner_id from a wider object', () => {
    const row = createSubscription(db, input, NOW);
    const other = createSubscription(db, { ...input, nextRenewal: '2027-06-01' }, NOW);
    const patch = { amountCents: 1, ...codeSet } as Partial<SubscriptionInput>;
    const updated = { ...row, amountCents: 1, updatedAt: LATER.toISOString() };
    expect(updateSubscription(db, row.id, patch, LATER)).toEqual(updated);
    expect(listSubscriptions(db)).toEqual([updated, other]);
    expect(expo.getAllSync("SELECT id FROM subscriptions WHERE id = 'evil'")).toEqual([]);
    expect(queue().map((q) => [q.row_id, q.op])).toEqual([
      [row.id, 'upsert'],
      [other.id, 'upsert'],
      [row.id, 'upsert'],
    ]);
  });

  // Required<> makes this list every editable field, so a field added to or dropped from the allowlist shows here.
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

  test('getLocalDb closes the database when opening fails, so retries leak nothing', () => {
    const shared = jest.requireMock<{ openDatabaseSync: jest.Mock }>('expo-sqlite');
    const calls = shared.openDatabaseSync.mock.calls.length;
    const opened: SQLiteDatabase[] = [];
    jest.isolateModules(() => {
      const { openDatabaseSync } = jest.requireMock<{ openDatabaseSync: jest.Mock }>('expo-sqlite');
      const client = jest.requireActual<typeof import('../client')>('../client');
      const newer = () => {
        const d = openTestDb();
        d.execSync('PRAGMA user_version = 99');
        jest.spyOn(d, 'closeSync');
        opened.push(d);
        return d;
      };
      openDatabaseSync.mockImplementationOnce(newer).mockImplementationOnce(newer);
      expect(() => client.getLocalDb()).toThrow(/newer app version/);
      expect(() => client.getLocalDb()).toThrow(/newer app version/);
      // The singleton stayed unset: the next call opens again and succeeds.
      const local = client.getLocalDb();
      expect(client.getLocalDb()).toBe(local);
    });
    shared.openDatabaseSync.mock.calls.splice(calls);
    expect(opened).toHaveLength(2);
    for (const d of opened) {
      expect(d.closeSync).toHaveBeenCalledTimes(1);
      expect(() => d.getFirstSync('SELECT 1')).toThrow(); // really closed
    }
  });
});
