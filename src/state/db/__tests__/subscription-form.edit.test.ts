// The edit flow end to end on real SQL: stored row -> form values -> validation -> patch -> stored row.
import type { SQLiteDatabase } from 'expo-sqlite';

import { nextRenewal } from '@/domain/billing';
import {
  makeSubscriptionSchema,
  toCreateInput,
  toFormValues,
  toSubscriptionInput,
  type FormValues,
} from '@/domain/subscription-form';

import { listServicePlans } from '../catalog';
import { initLocalDb, type LocalDb } from '../client';
import {
  createSubscription,
  getSubscription,
  updateSubscription,
  type SubscriptionInput,
} from '../subscriptions';
import { insertRow, openTestDb } from '../__fixtures__/node-sqlite';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const NOW = new Date('2027-02-10T12:00:00.000Z');
const LATER = new Date('2027-02-11T12:00:00.000Z');
const TODAY = '2027-02-11';
const ZONE = 'America/Toronto';
// Billed on the 31st; February is clamped to the 28th.
const input: SubscriptionInput = {
  ...{ customName: 'Gym', amountCents: 2599, currency: 'CAD', cycle: 'monthly' },
  ...{ billingAnchor: '2026-01-31', nextRenewal: '2027-02-28' },
};

let expo: SQLiteDatabase;
let db: LocalDb;
beforeEach(() => {
  expo = openTestDb();
  db = initLocalDb(expo);
});

const create = (o: Partial<SubscriptionInput> = {}) =>
  createSubscription(db, { ...input, ...o }, NOW);
/** What the edit screen does on save. */
const edit = (id: string, changes: Partial<FormValues> = {}, mark: '.' | ',' = '.') => {
  const original = getSubscription(db, id)!;
  const schema = makeSubscriptionSchema({ today: TODAY, original });
  const values = schema.parse({ ...toFormValues(original, mark), ...changes });
  return updateSubscription(db, id, toSubscriptionInput(values), LATER)!;
};

describe('saving without a change', () => {
  it.each<[string, Partial<SubscriptionInput>]>([
    ['a clamped month-end plan', {}],
    ['a custom cycle', { cycle: 'custom', cycleDays: 45 }],
    ['a trial', { isTrial: true, trialEnds: '2027-02-20' }],
    [
      'a trial and renewal in the past',
      {
        ...{ isTrial: true, trialEnds: '2027-01-20', nextRenewal: '2027-01-31' },
      },
    ],
    ['a free catalog plan with a nickname', { serviceId: 's', planId: 'p', amountCents: 0 }],
    ['a catalog service without a custom name', { serviceId: 's', customName: null }],
    [
      'fields the form does not show',
      {
        ...{ status: 'paused', usageStatus: 'rarely', valueRating: 2, needs: { hd: true } },
        ...{ essential: true, includedVia: 'bundle', reminderDays: [1, 7], source: 'ocr' },
      },
    ],
  ])('keeps every column of %s, the anchor included', (_name, stored) => {
    const row = create(stored);
    for (const mark of ['.', ','] as const) {
      expect(edit(row.id, {}, mark)).toEqual({ ...row, updatedAt: LATER.toISOString() });
    }
  });

  // cycle_days means nothing outside a custom cycle, but the table allows it; the form sends null.
  it('keeps the anchor of a monthly row that still has cycle_days', () => {
    const row = create({ cycleDays: 30 });
    expect(edit(row.id).billingAnchor).toBe('2026-01-31');
  });
});

describe('month-end anchors after an edit', () => {
  const following = (id: string) => {
    const { billingAnchor: anchor, cycle, cycleDays } = getSubscription(db, id)!;
    return nextRenewal({ anchor, cycle, cycleDays }, new Date('2027-03-01T17:00:00Z'), ZONE);
  };

  it.each<[string, Partial<FormValues>, string, string]>([
    ['the price', { price: '30,00' }, '2026-01-31', '2027-03-31'],
    ['the name', { customName: 'Pool' }, '2026-01-31', '2027-03-31'],
    ['monthly to weekly', { cycle: 'weekly' }, '2027-02-28', '2027-03-07'],
    ['monthly to quarterly', { cycle: 'quarterly' }, '2027-02-28', '2027-05-28'],
    ['monthly to yearly', { cycle: 'yearly' }, '2027-02-28', '2028-02-28'],
    ['monthly to 30 days', { cycle: 'custom', cycleDays: '30' }, '2027-02-28', '2027-03-30'],
    ['the renewal', { nextRenewal: '2027-02-15' }, '2027-02-15', '2027-03-15'],
    [
      'cycle and renewal',
      { cycle: 'quarterly', nextRenewal: '2027-03-31' },
      '2027-03-31',
      '2027-03-31',
    ],
  ])('changing %s', (_name, changes, anchor, next) => {
    const { id } = create();
    expect(edit(id, changes).billingAnchor).toBe(anchor);
    expect(following(id)).toBe(next);
    // A second save with nothing changed must not move it again.
    expect(edit(id).billingAnchor).toBe(anchor);
  });
});

it('partial patches re-anchor on each real cycle change, and never for unused cycle days', () => {
  const { id } = create({ cycle: 'custom', cycleDays: 30 });
  const patch = (p: Partial<SubscriptionInput>) => {
    const row = updateSubscription(db, id, p, LATER)!;
    return [row.cycle, row.cycleDays, row.billingAnchor];
  };
  const old = { billingAnchor: '2026-01-31' };
  expect(patch({ cycle: 'monthly' })).toEqual(['monthly', 30, '2027-02-28']);
  patch(old);
  expect(patch({ cycleDays: 45 })).toEqual(['monthly', 45, '2026-01-31']);
  expect(patch({ cycleDays: null })).toEqual(['monthly', null, '2026-01-31']);
  expect(() => patch({ cycle: 'custom' })).toThrow(/CHECK constraint failed/); // no days to use
  expect(getSubscription(db, id)).toMatchObject({ cycle: 'monthly', ...old });
  expect(patch({ cycle: 'custom', cycleDays: 30 })).toEqual(['custom', 30, '2027-02-28']);
  patch(old);
  expect(patch({ cycleDays: 30 })).toEqual(['custom', 30, '2026-01-31']);
  expect(() => patch({ cycleDays: null })).toThrow(/CHECK constraint failed/);
  expect(patch({ cycleDays: 31 })).toEqual(['custom', 31, '2027-02-28']);
});

it('a new subscription from the form is anchored on its renewal and survives an edit', () => {
  const values = { ...toFormValues(create()), nextRenewal: '2028-02-29', cycle: 'yearly' as const };
  const row = createSubscription(db, toCreateInput(values), NOW);
  expect(row).toMatchObject({ billingAnchor: '2028-02-29', nextRenewal: '2028-02-29' });
  expect(edit(row.id)).toEqual({ ...row, updatedAt: LATER.toISOString() });
});

it('switching a trial off clears its end date and leaves the anchor alone', () => {
  const { id } = create({ isTrial: true, trialEnds: '2027-01-20' });
  expect(edit(id, { isTrial: false })).toMatchObject({
    ...{ isTrial: false, trialEnds: null, billingAnchor: '2026-01-31' },
  });
  expect(getSubscription(db, id)?.trialEnds).toBeNull();
});

it('moves between a catalog service and a custom name without leaving the old ids behind', () => {
  const { id } = create({ serviceId: 's', planId: 'p', customName: null });
  expect(edit(id, { serviceId: null, customName: 'Gym' })).toMatchObject({
    ...{ serviceId: null, planId: null, customName: 'Gym' },
  });
  expect(edit(id, { serviceId: 's2', customName: '' })).toMatchObject({
    ...{ serviceId: 's2', planId: null, customName: null, billingAnchor: '2026-01-31' },
  });
});

it('a retired plan is no longer offered, but an unrelated edit keeps it', () => {
  const at = NOW.toISOString();
  insertRow(expo, 'catalog_services', {
    ...{ id: 's', name: 'Service', category: 'music', usage_measurable: 'partial' },
    ...{ regions: '["CA","US"]', fetched_at: at },
  });
  const plan = (id: string, o: object) =>
    insertRow(expo, 'catalog_plans', {
      ...{ id, service_id: 's', name: id, region: 'CA', currency: 'CAD', amount_cents: 999 },
      ...{ cycle: 'monthly', tier_rank: 1, last_verified_at: '2027-01-01', fetched_at: at, ...o },
    });
  plan('retired', { active: 0 });
  plan('us', { region: 'US', currency: 'USD' });
  expect(listServicePlans(db, 's', 'CA')).toEqual([]);
  expect(listServicePlans(db, 's', 'US').map((p) => p.id)).toEqual(['us']);
  expect(listServicePlans(db, "s' OR 1=1 --", 'US')).toEqual([]);
  const { id } = create({ serviceId: 's', planId: 'retired' });
  expect(edit(id, { price: '10' })).toMatchObject({ planId: 'retired', amountCents: 1000 });
});
