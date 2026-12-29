import { zodResolver } from '@hookform/resolvers/zod';
import type { Resolver } from 'react-hook-form';

import {
  emptyFormValues,
  makeSubscriptionSchema,
  MAX_PRICE_CENTS,
  parsePrice,
  toCreateInput,
  toFormValues,
  toPriceText,
  toSubscriptionInput,
  type FormValues,
} from '../subscription-form';

const TODAY = '2026-12-29';
const valid: FormValues = {
  ...emptyFormValues('CAD'),
  customName: ' Gym ',
  price: '25,99',
  nextRenewal: '2027-01-31',
};
const trial = { isTrial: true, trialEnds: '2027-01-05' };

/** The first error code per field, as the form shows it. */
const errors = (
  patch: Partial<FormValues>,
  original?: { nextRenewal: string; trialEnds: string | null },
) => {
  const result = makeSubscriptionSchema({ today: TODAY, original }).safeParse({
    ...valid,
    ...patch,
  });
  return Object.fromEntries(
    (result.error?.issues ?? []).map((i) => [i.path.join('.'), i.message]).reverse(),
  );
};

describe('parsePrice', () => {
  it.each([
    ['9.99', 999],
    ['9,99', 999],
    ['9', 900],
    ['0', 0],
    ['9.5', 950],
    [' 9.99\u00a0', 999],
    ['\u202f9,99', 999],
    ['0.29', 29],
    ['1.15', 115], // 1.15 * 100 is 114.99999999999999 in floats
    ['1299.99', 129999],
    ['1,299.99', 129999],
    ['1.299,99', 129999],
    ['1 299,99', 129999],
    ['1\u00a0299,99', 129999],
    ['1\u202f299', 129900],
    ['1,234,567', 123456700],
    ['.99', 99],
    [',99', 99],
    ['.5', 50],
    ['9.', 900],
    ['9,', 900],
    ['1 299,', 129900],
  ])('reads %j as %i cents', (text, cents) => {
    expect(parsePrice(text)).toBe(cents);
  });

  it.each([
    ...[
      '',
      ' ',
      '-1',
      '9.999',
      'abc',
      '9.99$',
      '1e3',
      '.',
      ',',
      '.,',
      '.999',
      '9 99',
      '1,29,999.00',
    ],
    ...['1,299', '1.299', '1,299,99', '1.299.99', '1,234.567,89', '0,299.99', '9'.repeat(20)],
  ])('rejects %j', (text) => {
    expect(parsePrice(text)).toBeNull();
  });
});

describe('makeSubscriptionSchema', () => {
  it('accepts valid values, a renewal today and a trial that ends on the renewal date', () => {
    expect(errors({})).toEqual({});
    expect(errors({ nextRenewal: TODAY })).toEqual({});
    expect(errors({ isTrial: true, trialEnds: valid.nextRenewal })).toEqual({});
  });

  it.each<[Partial<FormValues>, Record<string, string>]>([
    [{ customName: '  ' }, { customName: 'nameRequired' }],
    [{ customName: '', serviceId: 'netflix' }, {}],
    [{ customName: ` ${'x'.repeat(200)} ` }, {}],
    [{ customName: 'x'.repeat(201) }, { customName: 'nameTooLong' }],
    [{ price: '' }, { price: 'priceInvalid' }],
    [{ price: '1,299' }, { price: 'priceInvalid' }],
    [{ price: '-.99' }, { price: 'priceNegative' }],
    [{ price: '5'.padStart(32, '0') }, {}],
    [{ price: '5'.padStart(33, '0') }, { price: 'priceInvalid' }],
    [{ price: `-${'5'.padStart(32, '0')}` }, { price: 'priceInvalid' }],
    [{ price: '-x' }, { price: 'priceInvalid' }],
    [{ price: ' -5' }, { price: 'priceNegative' }],
    [{ price: '\u22125,00' }, { price: 'priceNegative' }],
    [{ price: '99999.99' }, {}],
    [{ price: '100000' }, { price: 'priceTooHigh' }],
    [{ nextRenewal: '' }, { nextRenewal: 'renewalRequired' }],
    [{ nextRenewal: '2027-02-30' }, { nextRenewal: 'renewalRequired' }],
    [{ nextRenewal: '2026-12-28' }, { nextRenewal: 'renewalPast' }],
    [{ cycle: 'custom', cycleDays: '3660' }, {}],
    [{ cycle: 'custom', cycleDays: '' }, { cycleDays: 'cycleDaysInvalid' }],
    [{ cycle: 'custom', cycleDays: '0' }, { cycleDays: 'cycleDaysInvalid' }],
    [{ cycle: 'custom', cycleDays: '1.5' }, { cycleDays: 'cycleDaysInvalid' }],
    [{ cycle: 'custom', cycleDays: '3661' }, { cycleDays: 'cycleDaysInvalid' }],
    [{ cycle: 'monthly', cycleDays: 'x' }, {}],
    [{ isTrial: true }, { trialEnds: 'trialEndRequired' }],
    [{ ...trial, trialEnds: '2026-12-28' }, { trialEnds: 'trialEndPast' }],
    [{ ...trial, trialEnds: '2027-02-01' }, { trialEnds: 'trialEndAfterRenewal' }],
    [{ isTrial: false, trialEnds: '2020-01-01' }, {}],
    [{ ...trial, nextRenewal: '' }, { nextRenewal: 'renewalRequired' }],
  ])('%j gives %j', (patch, expected) => {
    expect(errors(patch)).toEqual(expected);
  });

  it('lets an edit keep its original past dates, but not pick another past date', () => {
    const original = { nextRenewal: '2026-12-20', trialEnds: '2026-12-15' };
    const kept = { ...original, isTrial: true };
    expect(errors(kept, original)).toEqual({});
    expect(
      errors({ ...kept, nextRenewal: '2026-12-21', trialEnds: '2026-12-16' }, original),
    ).toEqual({ nextRenewal: 'renewalPast', trialEnds: 'trialEndPast' });
  });

  it('accepts service and plan ids of up to 200 characters', () => {
    const ids = (length: number) => ({ serviceId: 's'.repeat(length), planId: 'p'.repeat(length) });
    expect(errors(ids(200))).toEqual({});
    expect(Object.keys(errors(ids(201))).sort()).toEqual(['planId', 'serviceId']);
  });

  it('gives react-hook-form the code as the message', async () => {
    const resolver: Resolver<FormValues> = zodResolver(makeSubscriptionSchema({ today: TODAY }));
    const options = { fields: {}, shouldUseNativeValidation: false };
    const result = await resolver({ ...valid, price: '-1' }, undefined, options);
    expect(result.errors).toMatchObject({ price: { message: 'priceNegative' } });
  });
});

it.each([
  [0, '.', '0.00'],
  [5, ',', '0,05'],
  [129999, '.', '1299.99'],
  [MAX_PRICE_CENTS, ',', '99999,99'],
] as const)('toPriceText writes %i cents with %j as %s', (cents, mark, text) => {
  expect(toPriceText(cents, mark)).toBe(text);
});

describe('mapping', () => {
  const stored = {
    serviceId: null,
    planId: null,
    customName: 'Gym',
    amountCents: 2599,
    currency: 'CAD' as const,
    cycle: 'monthly' as const,
    cycleDays: null,
    nextRenewal: '2027-01-31',
    isTrial: false,
    trialEnds: null,
  };

  it('clears the fields that do not apply with null, and leaves out billingAnchor', () => {
    const stale = { ...valid, planId: 'p', cycleDays: '45', trialEnds: '2027-01-05' };
    expect(toSubscriptionInput(stale)).toEqual(stored);
  });

  it('keeps the fields that apply', () => {
    const full = { serviceId: 's', planId: 'p', customName: ' ', cycle: 'custom' as const };
    expect(toSubscriptionInput({ ...valid, ...trial, ...full, cycleDays: ' 45 ' })).toMatchObject({
      ...{ serviceId: 's', planId: 'p', customName: null, cycle: 'custom', cycleDays: 45 },
      ...trial,
    });
  });

  it('anchors a new subscription on its renewal date', () => {
    expect(toCreateInput(valid)).toEqual({ ...stored, billingAnchor: '2027-01-31' });
  });

  it('throws on a price that was never validated', () => {
    expect(() => toSubscriptionInput({ ...valid, price: 'x' })).toThrow(RangeError);
  });

  it('round-trips a stored subscription', () => {
    const custom = { ...stored, cycle: 'custom' as const, cycleDays: 45, ...trial };
    expect(toSubscriptionInput(toFormValues(stored))).toEqual(stored);
    expect(toSubscriptionInput(toFormValues(custom, ','))).toEqual(custom);
    expect(toFormValues(stored)).toEqual({ ...valid, customName: 'Gym', price: '25.99' });
  });

  it.each([0, 5, 99, 100, 129999, MAX_PRICE_CENTS])('round-trips %i cents', (amountCents) => {
    for (const separator of ['.', ','] as const) {
      expect(parsePrice(toFormValues({ ...stored, amountCents }, separator).price)).toBe(
        amountCents,
      );
    }
  });
});
