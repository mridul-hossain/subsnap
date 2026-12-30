// Edge cases on top of subscription-form.test.ts: locale price formats, real dates, time zones around midnight,
// cycle days, trials and names.
import * as fc from 'fast-check';

import { localDate } from '../billing';
import {
  emptyFormValues,
  makeSubscriptionSchema,
  MAX_PRICE_CENTS,
  parsePrice,
  toFormValues,
  toSubscriptionInput,
  type FormValues,
} from '../subscription-form';

const TODAY = '2026-12-29';
const valid: FormValues = {
  ...emptyFormValues('CAD'),
  customName: 'Gym',
  price: '9.99',
  nextRenewal: '2027-01-31',
};
type Original = Parameters<typeof makeSubscriptionSchema>[0]['original'];
const codes = (patch: Partial<FormValues>, today = TODAY, original?: Original) =>
  makeSubscriptionSchema({ today, original })
    .safeParse({ ...valid, ...patch })
    .error?.issues.map((i) => `${i.path.join('.')}:${i.message}`) ?? [];

describe('parsePrice', () => {
  const cents = fc.integer({ min: 0, max: MAX_PRICE_CENTS });

  it.each(['en-CA', 'en-US', 'fr-CA', 'fr-FR', 'de-DE'])(
    'reads every %s number format',
    (locale) => {
      const format = new Intl.NumberFormat(locale, { minimumFractionDigits: 2 });
      fc.assert(
        fc.property(cents, (c) => expect(parsePrice(format.format(c / 100))).toBe(c)),
        { seed: 20261229, examples: [[0], [1], [99_999], [100_000], [129_999], [MAX_PRICE_CENTS]] },
      );
    },
  );

  it('gives null or whole cents for any text, and never throws', () => {
    const char = fc.constantFrom(...'0123456789 .,-$\u00a0\u202f\u2212e');
    fc.assert(
      fc.property(fc.array(char, { maxLength: 12 }), (chars) => {
        const c = parsePrice(chars.join(''));
        expect(c === null || (Number.isSafeInteger(c) && c >= 0)).toBe(true);
      }),
      { seed: 20261229, numRuns: 1000 },
    );
  });

  // The currency has its own field: a sign is refused, never read as another amount.
  it.each(['$9.99', '9,99\u00a0$', 'CA$9.99', 'US$ 9.99', '9.99 CAD', '9,99 \u20ac'])(
    'rejects the currency sign in %j',
    (text) => {
      expect(parsePrice(text)).toBeNull();
      expect(codes({ price: text })).toEqual(['price:priceInvalid']);
    },
  );

  it.each([
    ...['9.990', '9,999', '0.001', '9..99', '9.,99', '9. 99', '9 .99', '+9.99', '9.99-', '(9.99)'],
    ...['1  299', '1 29', '12 34,56', '1299 000', '1 299 99', '0x10', 'NaN', 'Infinity', '\u0669'],
    ...['1,299,', '1.299.', '0,299.', '. 99', '9 .', '..9', '.9.', '9.,', ' . ', '1 299 .'],
    ...['1\u2019299.99', '10,000', '100.000', '1,299 000.00'],
  ])('rejects %j', (text) => {
    expect(parsePrice(text)).toBeNull();
  });

  it.each([
    ['4.35', 435],
    ['8.2', 820],
    ['1.005,10', 100510],
    ['99999,99', MAX_PRICE_CENTS],
    ['99\u202f999,99', MAX_PRICE_CENTS],
    ['007', 700],
    ['1,299.', 129900],
    ['1.299,', 129900],
    ['\u00a0.5 ', 50],
  ])('reads %j exactly', (text, expected) => {
    expect(parsePrice(text)).toBe(expected);
  });
});

it.each([
  ['100000.00', 'priceTooHigh'],
  ['100 000,00', 'priceTooHigh'],
  ['1,234,567', 'priceTooHigh'],
  ['-0.01', 'priceNegative'],
  ['- 5', 'priceNegative'],
  ['\u22121\u202f299,99', 'priceNegative'],
  ['--5', 'priceInvalid'],
  ['-9.', 'priceNegative'],
  ['\u2212 ,5', 'priceNegative'],
  ['-.', 'priceInvalid'],
  ['-1,299', 'priceInvalid'],
  ['100,000.', 'priceTooHigh'],
])('price %j gives %s', (price, code) => {
  expect(codes({ price })).toEqual([`price:${code}`]);
});

describe('dates', () => {
  it.each([
    ...['2027-02-29', '2100-02-29', '2027-02-30', '2027-04-31', '2027-13-01', '2027-00-10'],
    ...[
      '2027-01-00',
      '2027-1-5',
      '31/01/2027',
      '2027-01-31T00:00:00Z',
      ' 2027-01-31',
      '1899-12-31',
    ],
  ])('%j is not a date, for the renewal and the trial end', (date) => {
    expect(codes({ nextRenewal: date })).toEqual(['nextRenewal:renewalRequired']);
    expect(codes({ isTrial: true, trialEnds: date })).toEqual(['trialEnds:trialEndRequired']);
  });

  it('accepts Feb 29 in a leap year', () => {
    expect(codes({ nextRenewal: '2028-02-29' })).toEqual([]);
    expect(codes({ nextRenewal: '2028-02-29', isTrial: true, trialEnds: '2028-02-29' })).toEqual(
      [],
    );
  });

  it.each([
    ['2026-12-30T04:30:00Z', 'America/Toronto', '2026-12-29'],
    ['2026-12-30T04:30:00Z', 'America/St_Johns', '2026-12-30'],
    ['2026-12-30T04:59:59Z', 'America/Toronto', '2026-12-29'],
    ['2026-12-30T05:00:00Z', 'America/Toronto', '2026-12-30'],
    ['2027-01-01T07:59:59Z', 'America/Los_Angeles', '2026-12-31'],
    ['2026-12-31T10:00:00Z', 'Pacific/Kiritimati', '2027-01-01'],
    ['2027-03-14T05:00:00Z', 'America/Toronto', '2027-03-14'], // DST starts later that day
    ['2027-03-15T03:59:59Z', 'America/Toronto', '2027-03-14'],
    ['2027-11-08T04:59:59Z', 'America/Toronto', '2027-11-07'], // the 25-hour day
    ['2027-11-08T05:00:00Z', 'America/Toronto', '2027-11-08'],
    ['2028-03-01T04:59:59Z', 'America/Toronto', '2028-02-29'],
  ])('at %s in %s the first allowed renewal is %s', (now, zone, today) => {
    expect(localDate(new Date(now), zone)).toBe(today);
    const yesterday = new Date(Date.parse(today) - 86_400_000).toISOString().slice(0, 10);
    expect(codes({ nextRenewal: today }, today)).toEqual([]);
    expect(codes({ nextRenewal: yesterday }, today)).toEqual(['nextRenewal:renewalPast']);
    expect(codes({ nextRenewal: today, isTrial: true, trialEnds: today }, today)).toEqual([]);
    expect(codes({ nextRenewal: today, isTrial: true, trialEnds: yesterday }, today)).toEqual([
      'trialEnds:trialEndPast',
    ]);
  });

  it('an edit exempts each old date only in its own field', () => {
    const original = { nextRenewal: '2026-12-20', trialEnds: '2026-12-10' };
    const swapped = { isTrial: true, nextRenewal: '2026-12-10', trialEnds: '2026-12-20' };
    expect(codes(swapped, TODAY, original)).toEqual([
      'nextRenewal:renewalPast',
      'trialEnds:trialEndPast',
    ]);
    expect(codes({ ...original, isTrial: true, nextRenewal: TODAY }, TODAY, original)).toEqual([]);
  });

  it('an old non-trial row turned into a trial cannot take a past trial end', () => {
    const original = { nextRenewal: '2026-12-20', trialEnds: null };
    const patch = { nextRenewal: '2026-12-20', isTrial: true };
    expect(codes({ ...patch, trialEnds: '2026-12-20' }, TODAY, original)).toEqual([
      'trialEnds:trialEndPast',
    ]);
    // A future trial end is after the old renewal, so the renewal has to move too.
    expect(codes({ ...patch, trialEnds: '2027-01-05' }, TODAY, original)).toEqual([
      'trialEnds:trialEndAfterRenewal',
    ]);
  });
});

it.each(['-1', '1e2', '30.0', '3 0', '\u0663', '9'.repeat(30)])(
  'custom cycle days %j are refused, and ignored for other cycles',
  (cycleDays) => {
    expect(codes({ cycle: 'custom', cycleDays })).toEqual(['cycleDays:cycleDaysInvalid']);
    expect(codes({ cycle: 'yearly', cycleDays })).toEqual([]);
    expect(toSubscriptionInput({ ...valid, cycle: 'yearly', cycleDays }).cycleDays).toBeNull();
  },
);

it('an empty form reports every missing field at once', () => {
  const empty = { ...emptyFormValues('USD'), isTrial: true, cycle: 'custom' as const };
  expect(codes(empty).sort()).toEqual([
    'customName:nameRequired',
    'cycleDays:cycleDaysInvalid',
    'nextRenewal:renewalRequired',
    'price:priceInvalid',
    'trialEnds:trialEndRequired',
  ]);
});

it('keeps accents, quotes and emoji in a name, and trims non-breaking spaces', () => {
  const customName = "\u00a0L'Équipe \u{1F3CB} «Été»\u202f";
  expect(codes({ customName })).toEqual([]);
  expect(toSubscriptionInput({ ...valid, customName }).customName).toBe("L'Équipe \u{1F3CB} «Été»");
  expect(codes({ customName: '\u00a0\u202f' })).toEqual(['customName:nameRequired']);
});

it('a plan without a service is dropped; a service keeps its plan and its custom name', () => {
  expect(toSubscriptionInput({ ...valid, planId: 'stale' }).planId).toBeNull();
  const service = { ...valid, serviceId: 'netflix', planId: 'p' };
  expect(toSubscriptionInput(service)).toMatchObject({
    ...{ serviceId: 'netflix', planId: 'p', customName: 'Gym' },
  });
});

it('turning the trial off and on again in the form keeps the typed date; saving off drops it', () => {
  const stored = toSubscriptionInput({ ...valid, isTrial: true, trialEnds: '2027-01-05' });
  const off = { ...toFormValues(stored), isTrial: false };
  expect(toSubscriptionInput({ ...off, isTrial: true })).toEqual(stored);
  expect(toSubscriptionInput(off)).toEqual({ ...stored, isTrial: false, trialEnds: null });
});
