// initLocalDb and the getLocalDb singleton (opened offline, with no account).
import type { SQLiteDatabase } from 'expo-sqlite';

import { initLocalDb } from '../client';
import { createSubscription, listSubscriptions } from '../subscriptions';
import { insertRow, openTestDb } from '../__fixtures__/node-sqlite';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));
jest.mock('expo-sqlite', () => ({
  openDatabaseSync: jest.fn(() => jest.requireActual('../__fixtures__/node-sqlite').openTestDb()),
}));

const NOW = new Date('2026-12-25T12:00:00.000Z');
const T = NOW.toISOString();

// A fresh module registry per test, so the singleton starts unset. The mock function is shared across
// registries, so its calls are cleared too.
const { openDatabaseSync } = jest.requireMock<{ openDatabaseSync: jest.Mock }>('expo-sqlite');
let client: typeof import('../client');
beforeEach(() => {
  openDatabaseSync.mockClear();
  jest.isolateModules(() => {
    client = jest.requireActual<typeof import('../client')>('../client');
  });
});

test('initLocalDb turns on foreign keys and WAL, and reopening keeps the data', () => {
  const fresh = openTestDb();
  fresh.execSync('PRAGMA foreign_keys = OFF'); // node:sqlite defaults to ON, a device to OFF
  const exec = jest.spyOn(fresh, 'execSync');
  const first = initLocalDb(fresh);
  expect(exec).toHaveBeenCalledWith(expect.stringMatching(/PRAGMA journal_mode = WAL/));
  expect(fresh.getFirstSync('PRAGMA foreign_keys')).toEqual({ foreign_keys: 1 });
  const { id } = createSubscription(
    first,
    {
      customName: 'Gym',
      amountCents: 2599,
      currency: 'CAD',
      cycle: 'monthly',
      billingAnchor: '2026-01-31',
      nextRenewal: '2027-01-31',
    },
    NOW,
  );
  expect(listSubscriptions(initLocalDb(fresh)).map((s) => s.id)).toEqual([id]);
});

test('getLocalDb opens subsnap.db once and keeps returning that instance', () => {
  const local = client.getLocalDb();
  expect(client.getLocalDb()).toBe(local);
  expect(client.getLocalDb()).toBe(local);
  expect(openDatabaseSync.mock.calls).toEqual([['subsnap.db']]);
  expect(listSubscriptions(local)).toEqual([]);
});

test('a failed open (newer database) is closed, leaks no row values, is not cached and is retried', () => {
  const opened: SQLiteDatabase[] = [];
  const newer = () => {
    const d = openTestDb();
    initLocalDb(d);
    insertRow(d, 'subscriptions', {
      id: 'keep',
      custom_name: 'Private Gym',
      amount_cents: 4242,
      currency: 'CAD',
      cycle: 'monthly',
      billing_anchor: '2026-01-31',
      next_renewal: '2026-02-28',
      created_at: T,
      updated_at: T,
    });
    d.execSync('PRAGMA user_version = 99');
    jest.spyOn(d, 'closeSync');
    opened.push(d);
    return d;
  };
  openDatabaseSync.mockImplementationOnce(newer).mockImplementationOnce(newer);
  let message = '';
  try {
    client.getLocalDb();
  } catch (e) {
    message = (e as Error).message;
  }
  expect(message).toMatch(/version 99.*newer app version/);
  expect(message).not.toMatch(/Private Gym|4242|keep/);
  expect(() => client.getLocalDb()).toThrow(/newer app version/);
  // The singleton stayed unset: the next call opens again, succeeds and is kept.
  const local = client.getLocalDb();
  expect(client.getLocalDb()).toBe(local);
  expect(openDatabaseSync.mock.calls).toEqual([['subsnap.db'], ['subsnap.db'], ['subsnap.db']]);
  expect(opened).toHaveLength(2);
  for (const d of opened) {
    expect(d.closeSync).toHaveBeenCalledTimes(1);
    expect(() => d.getFirstSync('SELECT 1')).toThrow(); // really closed
  }
});
