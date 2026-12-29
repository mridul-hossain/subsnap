import {
  localDate,
  monthlyEquivalent,
  nextRenewal,
  reminderDates,
  wasteTotal,
  type Cycle,
  type WasteSubscription,
} from '../billing';

const unknownCycle = 'daily' as unknown as Cycle;

const TORONTO = 'America/Toronto';
const LA = 'America/Los_Angeles';

// 17:00 UTC is the same calendar day in Toronto (12:00) and Los Angeles (09:00).
const on = (day: string) => new Date(`${day}T17:00:00Z`);

const wallTime = (instant: Date, timeZone: string) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(instant);

describe('localDate', () => {
  const instant = new Date('2027-01-01T05:00:00Z');

  it.each([
    ['America/Vancouver', '2026-12-31'],
    ['Pacific/Auckland', '2027-01-01'],
  ])('is the calendar date in %s', (timeZone, expected) => {
    expect(localDate(instant, timeZone)).toBe(expected);
  });

  it('rejects an unknown time zone', () => {
    expect(() => localDate(instant, 'Mars/Base')).toThrow(RangeError);
  });
});

describe('nextRenewal', () => {
  const next = (anchor: string, cycle: Cycle, today: string, cycleDays?: number | null) =>
    nextRenewal({ anchor, cycle, cycleDays }, on(today), TORONTO);

  it.each([
    ['future anchor unchanged', '2027-01-05', 'monthly', '2026-12-24', '2027-01-05'],
    ['anchor today unchanged', '2026-12-24', 'monthly', '2026-12-24', '2026-12-24'],
    ['weekly +7 days', '2026-12-20', 'weekly', '2026-12-24', '2026-12-27'],
    ['weekly across the new year', '2026-12-28', 'weekly', '2027-01-02', '2027-01-04'],
    ['monthly same day', '2026-11-15', 'monthly', '2026-12-24', '2027-01-15'],
    ['monthly Dec 31 to Jan 31', '2026-12-31', 'monthly', '2027-01-01', '2027-01-31'],
    // Jan 31 clamps to month end without drift
    ['Jan 31 monthly', '2027-01-31', 'monthly', '2027-02-01', '2027-02-28'],
    ['Jan 31 monthly', '2027-01-31', 'monthly', '2027-03-01', '2027-03-31'],
    ['Jan 31 monthly', '2027-01-31', 'monthly', '2027-04-01', '2027-04-30'],
    ['Jan 31 monthly', '2027-01-31', 'monthly', '2027-05-01', '2027-05-31'],
    ['Jan 31 monthly, leap year', '2028-01-31', 'monthly', '2028-02-01', '2028-02-29'],
    ['Jan 31 monthly, leap year', '2028-01-31', 'monthly', '2028-03-01', '2028-03-31'],
    ['Jan 30 monthly clamps in Feb', '2027-01-30', 'monthly', '2027-02-01', '2027-02-28'],
    ['Jan 30 monthly back to the 30th', '2027-01-30', 'monthly', '2027-03-01', '2027-03-30'],
    ['quarterly from Jan 31', '2026-01-31', 'quarterly', '2026-02-01', '2026-04-30'],
    ['quarterly from Jan 31, no drift', '2026-01-31', 'quarterly', '2026-05-01', '2026-07-31'],
    ['yearly same date', '2025-03-01', 'yearly', '2026-12-24', '2027-03-01'],
    // Feb 29 yearly: Feb 28 in common years, Feb 29 again in leap years
    ['Feb 29 yearly', '2028-02-29', 'yearly', '2028-03-01', '2029-02-28'],
    ['Feb 29 yearly', '2028-02-29', 'yearly', '2029-03-01', '2030-02-28'],
    ['Feb 29 yearly', '2028-02-29', 'yearly', '2031-03-01', '2032-02-29'],
    ['many cycles in the past', '2020-01-31', 'monthly', '2026-12-24', '2026-12-31'],
    ['earliest supported year, 1900', '1900-01-01', 'yearly', '2026-12-24', '2027-01-01'],
  ] as const)('%s: %s %s, today %s -> %s', (_case, anchor, cycle, today, expected) => {
    expect(next(anchor, cycle, today)).toBe(expected);
  });

  it.each([
    [10, '2026-12-01', '2026-12-31'],
    [45, '2026-11-30', '2027-01-14'],
    [3660, '2026-12-24', '2026-12-24'], // the longest custom cycle is accepted
  ])('custom every %p days from %s -> %s (today 2026-12-24)', (cycleDays, anchor, expected) => {
    expect(next(anchor, 'custom', '2026-12-24', cycleDays)).toBe(expected);
  });

  it('uses today in the user time zone, not UTC (Toronto evening is already tomorrow in UTC)', () => {
    const now = new Date('2027-01-01T03:00:00Z'); // 2026-12-31 22:00 in Toronto
    const input = { anchor: '2026-12-31', cycle: 'monthly' } as const;
    expect(nextRenewal(input, now, TORONTO)).toBe('2026-12-31');
    expect(nextRenewal(input, now, 'UTC')).toBe('2027-01-31');
  });

  it.each([
    // Los Angeles late evening: 2027-01-31 23:30 local
    ['2027-02-01T07:30:00Z', LA, '2027-01-31', 'monthly', '2027-01-31'],
    // Toronto 01:30 EST on 2027-03-14, just before spring forward
    ['2027-03-14T06:30:00Z', TORONTO, '2027-02-14', 'monthly', '2027-03-14'],
    ['2027-03-14T06:30:00Z', TORONTO, '2027-02-13', 'monthly', '2027-04-13'],
    // Toronto 01:30 EDT on 2026-11-01, the repeated hour
    ['2026-11-01T05:30:00Z', TORONTO, '2026-10-25', 'weekly', '2026-11-01'],
    ['2026-11-01T05:30:00Z', TORONTO, '2026-10-31', 'monthly', '2026-11-30'],
  ] as const)('uses the zone date at %s in %s: %s %s -> %s', (now, tz, anchor, cycle, expected) => {
    expect(nextRenewal({ anchor, cycle }, new Date(now), tz)).toBe(expected);
  });

  it.each([null, undefined, 0, -7, 1.5, 3661])('rejects custom cycleDays %p', (cycleDays) => {
    expect(() => next('2026-12-01', 'custom', '2026-12-24', cycleDays)).toThrow(RangeError);
  });

  it('says why a custom cycle over 3660 days is rejected', () => {
    expect(() => next('2026-12-24', 'custom', '2026-12-24', 3661)).toThrow(/at most 3660/);
  });

  it('rejects an unknown cycle', () => {
    const run = () => next('2026-12-01', unknownCycle, '2026-12-24');
    expect(run).toThrow(RangeError);
    expect(run).toThrow('Unknown cycle');
  });

  it.each(['2026-02-30', '2026/01/01', '2026-1-5', '', '1899-12-31', '0050-01-01'])(
    'rejects the invalid date %p',
    (anchor) => {
      expect(() => next(anchor, 'monthly', '2026-12-24')).toThrow(RangeError);
    },
  );

  it('rejects an unknown time zone', () => {
    expect(() =>
      nextRenewal({ anchor: '2026-12-01', cycle: 'monthly' }, on('2026-12-24'), 'Mars/Base'),
    ).toThrow(RangeError);
  });

  // Each part of the parseDate range check: month 0, month 13, day 0, and the message.
  it.each(['2026-00-10', '2026-13-01', '2026-01-00', '2026-04-31'])(
    'rejects the out-of-range date %p and names it',
    (anchor) => {
      expect(() => next(anchor, 'monthly', '2026-12-24')).toThrow(`Invalid date: ${anchor}`);
    },
  );

  it('rejects an invalid now', () => {
    expect(() =>
      nextRenewal({ anchor: '2026-12-01', cycle: 'monthly' }, new Date('not a date'), TORONTO),
    ).toThrow(RangeError);
  });

  it('rejects NaN custom cycleDays', () => {
    expect(() => next('2026-12-01', 'custom', '2026-12-24', Number.NaN)).toThrow(
      /positive integer cycleDays/,
    );
  });

  it.each(['weekly', 'monthly', 'quarterly', 'yearly'] as const)(
    'ignores cycleDays for %s',
    (cycle) => {
      expect(() => next('2026-12-01', cycle, '2026-12-24', 0)).not.toThrow();
      expect(next('2026-12-01', cycle, '2026-12-24', 9999)).toBe(
        next('2026-12-01', cycle, '2026-12-24'),
      );
    },
  );
});

describe('monthlyEquivalent', () => {
  const cad = (cents: number) => ({ cents, currency: 'CAD' as const });

  it('keeps a monthly price as is', () => {
    expect(monthlyEquivalent(cad(1599), { cycle: 'monthly' })).toEqual(cad(1599));
  });

  it('keeps the currency', () => {
    expect(monthlyEquivalent({ cents: 12000, currency: 'USD' }, { cycle: 'yearly' })).toEqual({
      cents: 1000,
      currency: 'USD',
    });
  });

  it.each([
    [300, 1300],
    [1000, 4333], // 4333.33
    [2, 9], // 8.67
  ])('weekly x52/12: %p -> %p', (cents, expected) => {
    expect(monthlyEquivalent(cad(cents), { cycle: 'weekly' }).cents).toBe(expected);
  });

  it.each([
    [3000, 1000],
    [1000, 333], // 333.33
    [2000, 667], // 666.67
  ])('quarterly /3: %p -> %p', (cents, expected) => {
    expect(monthlyEquivalent(cad(cents), { cycle: 'quarterly' }).cents).toBe(expected);
  });

  it.each([
    [12000, 1000],
    [9999, 833], // 833.25
    [1206, 101], // 100.5 rounds half up
    [1194, 100], // 99.5 rounds half up
  ])('yearly /12: %p -> %p', (cents, expected) => {
    expect(monthlyEquivalent(cad(cents), { cycle: 'yearly' }).cents).toBe(expected);
  });

  it.each([
    [1000, 14, 2173], // 2172.62
    [1200, 30, 1217], // 1216.67
    [1200, 365, 100],
    [2400, 730, 100],
    [6, 365, 1], // 0.5 rounds half up
  ])('custom x365/12/cycleDays: %p every %p days -> %p', (cents, cycleDays, expected) => {
    expect(monthlyEquivalent(cad(cents), { cycle: 'custom', cycleDays }).cents).toBe(expected);
  });

  it('returns 0 for a free subscription', () => {
    expect(monthlyEquivalent(cad(0), { cycle: 'weekly' })).toEqual(cad(0));
  });

  it.each([null, undefined, 0, -30, 2.5])(
    'rejects a custom cycle with cycleDays %p',
    (cycleDays) => {
      expect(() => monthlyEquivalent(cad(1000), { cycle: 'custom', cycleDays })).toThrow(
        RangeError,
      );
    },
  );

  it.each([-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 2147483648, Number.MAX_SAFE_INTEGER + 2])(
    'rejects the price %p cents',
    (cents) => {
      expect(() => monthlyEquivalent(cad(cents), { cycle: 'monthly' })).toThrow(RangeError);
    },
  );

  it('accepts the DB int maximum, 2147483647 cents', () => {
    expect(monthlyEquivalent(cad(2147483647), { cycle: 'weekly' }).cents).toBe(9305762470);
  });

  it('accepts a custom cycle of 3660 days and rejects 3661', () => {
    expect(monthlyEquivalent(cad(1200), { cycle: 'custom', cycleDays: 3660 }).cents).toBe(10);
    expect(() => monthlyEquivalent(cad(1200), { cycle: 'custom', cycleDays: 3661 })).toThrow(
      /at most 3660/,
    );
  });

  it('rejects an unknown cycle', () => {
    const run = () => monthlyEquivalent(cad(1000), { cycle: unknownCycle });
    expect(run).toThrow(RangeError);
    expect(run).toThrow('Unknown cycle');
  });

  it('says why a bad price is rejected', () => {
    expect(() => monthlyEquivalent(cad(2147483648), { cycle: 'monthly' })).toThrow(
      /integer cents from 0 to 2147483647/,
    );
  });

  it('ignores cycleDays for a non-custom cycle', () => {
    expect(monthlyEquivalent(cad(12000), { cycle: 'yearly', cycleDays: 0 })).toEqual(cad(1000));
  });
});

describe('wasteTotal', () => {
  let seq = 0;
  const sub = (over: Partial<WasteSubscription> = {}): WasteSubscription => ({
    id: `sub-${++seq}`,
    price: { cents: 1000, currency: 'CAD' },
    cycle: 'monthly',
    status: 'active',
    usageStatus: 'rarely',
    isTrial: false,
    deletedAt: null,
    ...over,
  });
  const none = new Set<string>();

  it('is empty for no subscriptions', () => {
    expect(wasteTotal([], none)).toEqual({});
  });

  it('counts active subscriptions marked rarely or never', () => {
    expect(
      wasteTotal([sub({ usageStatus: 'rarely' }), sub({ usageStatus: 'never' })], none),
    ).toEqual({ CAD: 2000 });
  });

  it.each(['daily', 'weekly', 'monthly', 'unknown'] as const)('ignores usage %p', (usageStatus) => {
    expect(wasteTotal([sub({ usageStatus })], none)).toEqual({});
  });

  it('keeps CAD and USD in separate totals of monthly equivalents', () => {
    const subs = [
      sub({ price: { cents: 1599, currency: 'CAD' }, cycle: 'monthly' }),
      sub({ price: { cents: 12000, currency: 'USD' }, cycle: 'yearly', usageStatus: 'never' }),
      sub({ price: { cents: 300, currency: 'CAD' }, cycle: 'weekly' }),
    ];
    expect(wasteTotal(subs, none)).toEqual({ CAD: 2899, USD: 1000 });
  });

  it('has no key for a currency without waste', () => {
    expect(wasteTotal([sub({ price: { cents: 500, currency: 'USD' } })], none)).toEqual({
      USD: 500,
    });
  });

  it('has no key for a counted free subscription (0 cents)', () => {
    const free = sub({ usageStatus: 'never', price: { cents: 0, currency: 'CAD' } });
    expect(wasteTotal([free], none)).toEqual({});
  });

  it('has no key when the monthly equivalent rounds to 0 (1 cent yearly)', () => {
    const tiny = sub({ cycle: 'yearly', price: { cents: 1, currency: 'CAD' } });
    expect(wasteTotal([tiny], none)).toEqual({});
  });

  it('rounds each subscription before adding (100.5 + 100.5 = 202, not 201)', () => {
    const yearly = { price: { cents: 1206, currency: 'CAD' as const }, cycle: 'yearly' as const };
    expect(wasteTotal([sub(yearly), sub(yearly)], none)).toEqual({ CAD: 202 });
  });

  it('excludes cancelled, paused and deleted subscriptions', () => {
    const subs = [
      sub({ status: 'cancelled', usageStatus: 'never' }),
      sub({ status: 'paused', usageStatus: 'never' }),
      sub({ deletedAt: '2026-12-01T10:00:00Z', usageStatus: 'never' }),
    ];
    expect(wasteTotal(subs, none)).toEqual({});
  });

  it('counts an unknown-usage subscription with no measured use in 60 days (Android)', () => {
    const s = sub({ usageStatus: 'unknown' });
    expect(wasteTotal([s], new Set([s.id]))).toEqual({ CAD: 1000 });
  });

  it('does not let measured non-use override what the user said (phone usage only raises)', () => {
    const subs = (['daily', 'weekly', 'monthly'] as const).map((usageStatus) =>
      sub({ usageStatus }),
    );
    expect(wasteTotal(subs, new Set(subs.map((s) => s.id)))).toEqual({});
  });

  it('excludes cancelled, paused and deleted subscriptions with no measured use', () => {
    const subs = [
      sub({ usageStatus: 'unknown', status: 'cancelled' }),
      sub({ usageStatus: 'unknown', status: 'paused' }),
      sub({ usageStatus: 'unknown', deletedAt: '2026-12-01T10:00:00Z' }),
    ];
    expect(wasteTotal(subs, new Set(subs.map((s) => s.id)))).toEqual({});
  });

  it('excludes a free trial marked never', () => {
    expect(wasteTotal([sub({ isTrial: true, usageStatus: 'never' })], none)).toEqual({});
  });

  it('excludes a free trial with unknown usage and no measured use in 60 days', () => {
    const s = sub({ isTrial: true, usageStatus: 'unknown' });
    expect(wasteTotal([s], new Set([s.id]))).toEqual({});
  });

  it('counts a subscription once when it is both marked never and unused on the phone', () => {
    const s = sub({ usageStatus: 'never' });
    expect(wasteTotal([s], new Set([s.id]))).toEqual({ CAD: 1000 });
  });

  it('keeps the non-zero currency and drops the one whose rows all round to 0', () => {
    const subs = [
      sub({ price: { cents: 1000, currency: 'CAD' } }),
      sub({ cycle: 'yearly', price: { cents: 5, currency: 'USD' } }),
      sub({ usageStatus: 'never', price: { cents: 0, currency: 'USD' } }),
    ];
    expect(wasteTotal(subs, none)).toEqual({ CAD: 1000 });
  });

  it('ignores ids in the no-use set that match no subscription', () => {
    expect(wasteTotal([sub({ usageStatus: 'unknown' })], new Set(['other-id']))).toEqual({});
  });

  it.each([
    ['a negative price', { price: { cents: -1, currency: 'CAD' as const } }, /integer cents/],
    [
      'a price over the DB int',
      { price: { cents: 2147483648, currency: 'CAD' as const } },
      /integer cents/,
    ],
    ['an unknown cycle', { cycle: unknownCycle }, /Unknown cycle/],
    ['custom without cycleDays', { cycle: 'custom' as const }, /positive integer cycleDays/],
    ['custom over 3660 days', { cycle: 'custom' as const, cycleDays: 3661 }, /at most 3660/],
  ])('rejects a counted subscription with %s', (_case, over, message) => {
    expect(() => wasteTotal([sub(over)], none)).toThrow(RangeError);
    expect(() => wasteTotal([sub(over)], none)).toThrow(message);
  });

  // Regression (S2-1b): a valid price whose monthly equivalent exceeds 2147483647 must not throw.
  it('accepts every price monthlyEquivalent accepts (weekly at the DB int maximum)', () => {
    const big = sub({ cycle: 'weekly', price: { cents: 2147483647, currency: 'CAD' } });
    expect(wasteTotal([big], none)).toEqual({ CAD: 9305762470 });
  });

  it('accepts a custom 1-day cycle price whose monthly equivalent exceeds the DB int', () => {
    const daily = sub({
      cycle: 'custom',
      cycleDays: 1,
      price: { cents: 100000000, currency: 'USD' },
    });
    expect(wasteTotal([daily], none)).toEqual({ USD: 3041666667 });
  });

  it('adds two wasted prices at the DB int maximum in one currency exactly', () => {
    const big = {
      cycle: 'weekly' as const,
      price: { cents: 2147483647, currency: 'CAD' as const },
    };
    const total = wasteTotal([sub(big), sub({ ...big, usageStatus: 'never' })], none);
    expect(total).toEqual({ CAD: 2 * 9305762470 });
    expect(Number.isSafeInteger(total.CAD)).toBe(true);
  });
});

describe('reminderDates', () => {
  it('gives 09:00 local time N days before the renewal', () => {
    const reminders = reminderDates('2027-01-15', [3], TORONTO);
    expect(reminders.map((d) => d.toISOString())).toEqual(['2027-01-12T14:00:00.000Z']);
    expect(reminders.map((d) => wallTime(d, TORONTO))).toEqual(['2027-01-12, 09:00']);
  });

  it('gives 09:00 on the renewal day for 0 days', () => {
    expect(reminderDates('2027-01-15', [0], LA).map((d) => d.toISOString())).toEqual([
      '2027-01-15T17:00:00.000Z',
    ]);
  });

  it('crosses month and year boundaries', () => {
    expect(reminderDates('2027-01-02', [3], TORONTO).map((d) => d.toISOString())).toEqual([
      '2026-12-30T14:00:00.000Z',
    ]);
  });

  it('returns several reminders earliest first without duplicates', () => {
    expect(reminderDates('2027-01-15', [1, 7, 3, 7], TORONTO).map((d) => d.toISOString())).toEqual([
      '2027-01-08T14:00:00.000Z',
      '2027-01-12T14:00:00.000Z',
      '2027-01-14T14:00:00.000Z',
    ]);
  });

  it('returns nothing for no reminder days', () => {
    expect(reminderDates('2027-01-15', [], TORONTO)).toEqual([]);
  });

  // 2026: clocks spring forward on Sun Mar 8 and fall back on Sun Nov 1 in both zones.
  it.each([
    // Toronto spring forward: EST (UTC-5) before, EDT (UTC-4) from Mar 8
    [TORONTO, '2026-03-10', 3, '2026-03-07T14:00:00.000Z'],
    [TORONTO, '2026-03-10', 2, '2026-03-08T13:00:00.000Z'],
    [TORONTO, '2026-03-10', 1, '2026-03-09T13:00:00.000Z'],
    // Toronto fall back: EDT before, EST from Nov 1
    [TORONTO, '2026-11-03', 3, '2026-10-31T13:00:00.000Z'],
    [TORONTO, '2026-11-03', 2, '2026-11-01T14:00:00.000Z'],
    [TORONTO, '2026-11-03', 1, '2026-11-02T14:00:00.000Z'],
    // Los Angeles spring forward: PST (UTC-8) before, PDT (UTC-7) from Mar 8
    [LA, '2026-03-09', 2, '2026-03-07T17:00:00.000Z'],
    [LA, '2026-03-09', 1, '2026-03-08T16:00:00.000Z'],
    [LA, '2026-03-09', 0, '2026-03-09T16:00:00.000Z'],
    // Los Angeles fall back: PDT before, PST from Nov 1
    [LA, '2026-11-02', 2, '2026-10-31T16:00:00.000Z'],
    [LA, '2026-11-02', 1, '2026-11-01T17:00:00.000Z'],
    [LA, '2026-11-02', 0, '2026-11-02T17:00:00.000Z'],
  ])('DST week %s: renewal %s, %p days before -> %s', (tz, renewal, days, expected) => {
    const reminders = reminderDates(renewal, [days], tz);
    expect(reminders.map((d) => d.toISOString())).toEqual([expected]);
    expect(reminders.map((d) => wallTime(d, tz).slice(-5))).toEqual(['09:00']);
  });

  it('spans a DST change in one list and keeps every reminder at 09:00 local', () => {
    const reminders = reminderDates('2026-03-12', [7, 3, 1], TORONTO);
    expect(reminders.map((d) => wallTime(d, TORONTO))).toEqual([
      '2026-03-05, 09:00',
      '2026-03-09, 09:00',
      '2026-03-11, 09:00',
    ]);
  });

  it.each([-1, 1.5, Number.NaN])('rejects the reminder day %p', (days) => {
    expect(() => reminderDates('2027-01-15', [days], TORONTO)).toThrow(RangeError);
  });

  it('rejects an invalid renewal date', () => {
    expect(() => reminderDates('2027-02-30', [3], TORONTO)).toThrow(RangeError);
  });

  it('rejects an unknown time zone', () => {
    expect(() => reminderDates('2027-01-15', [3], 'Mars/Base')).toThrow(RangeError);
  });

  it('rejects an unknown time zone even with no reminder days', () => {
    expect(() => reminderDates('2027-01-15', [], 'Mars/Base')).toThrow(RangeError);
  });

  it('rejects an invalid renewal date even with no reminder days', () => {
    expect(() => reminderDates('2027-13-01', [], TORONTO)).toThrow('Invalid date: 2027-13-01');
  });

  it.each([Number.POSITIVE_INFINITY, -7])('says why the reminder day %p is rejected', (days) => {
    expect(() => reminderDates('2027-01-15', [3, days], TORONTO)).toThrow(/non-negative integers/);
  });

  it('rejects a reminder that would fall before 1900', () => {
    expect(() => reminderDates('1900-01-10', [10], TORONTO)).toThrow(RangeError);
    expect(reminderDates('1900-01-10', [9], 'UTC').map((d) => d.toISOString())).toEqual([
      '1900-01-01T09:00:00.000Z',
    ]);
  });

  it('gives the same instants whatever the order or duplicates of reminder days (LA fall back)', () => {
    const a = reminderDates('2026-11-03', [0, 2, 2, 7], LA).map((d) => d.toISOString());
    const b = reminderDates('2026-11-03', [7, 0, 2], LA).map((d) => d.toISOString());
    expect(a).toEqual(b);
    expect(a).toEqual([
      '2026-10-27T16:00:00.000Z',
      '2026-11-01T17:00:00.000Z',
      '2026-11-03T17:00:00.000Z',
    ]);
  });
});
