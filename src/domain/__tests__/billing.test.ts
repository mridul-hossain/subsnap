import {
  monthlyEquivalent,
  nextRenewal,
  reminderDates,
  wasteTotal,
  type WasteSubscription,
} from '../billing';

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

describe('nextRenewal', () => {
  it('returns a future anchor unchanged', () => {
    expect(nextRenewal({ anchor: '2027-01-05', cycle: 'monthly' }, on('2026-12-24'), TORONTO)).toBe(
      '2027-01-05',
    );
  });

  it('returns the anchor when it is today', () => {
    expect(nextRenewal({ anchor: '2026-12-24', cycle: 'monthly' }, on('2026-12-24'), TORONTO)).toBe(
      '2026-12-24',
    );
  });

  it('advances weekly by 7 days', () => {
    expect(nextRenewal({ anchor: '2026-12-20', cycle: 'weekly' }, on('2026-12-24'), TORONTO)).toBe(
      '2026-12-27',
    );
  });

  it('advances weekly across the new year', () => {
    expect(nextRenewal({ anchor: '2026-12-28', cycle: 'weekly' }, on('2027-01-02'), TORONTO)).toBe(
      '2027-01-04',
    );
  });

  it('advances monthly on the same day of month', () => {
    expect(nextRenewal({ anchor: '2026-11-15', cycle: 'monthly' }, on('2026-12-24'), TORONTO)).toBe(
      '2027-01-15',
    );
  });

  it('advances monthly from December 31 to January 31', () => {
    expect(nextRenewal({ anchor: '2026-12-31', cycle: 'monthly' }, on('2027-01-01'), TORONTO)).toBe(
      '2027-01-31',
    );
  });

  it.each([
    ['2027-02-01', '2027-02-28'],
    ['2027-03-01', '2027-03-31'],
    ['2027-04-01', '2027-04-30'],
    ['2027-05-01', '2027-05-31'],
  ])('Jan 31 monthly clamps to month end without drift (today %s -> %s)', (today, expected) => {
    expect(nextRenewal({ anchor: '2027-01-31', cycle: 'monthly' }, on(today), TORONTO)).toBe(
      expected,
    );
  });

  it.each([
    ['2028-02-01', '2028-02-29'],
    ['2028-03-01', '2028-03-31'],
  ])('Jan 31 monthly in a leap year (today %s -> %s)', (today, expected) => {
    expect(nextRenewal({ anchor: '2028-01-31', cycle: 'monthly' }, on(today), TORONTO)).toBe(
      expected,
    );
  });

  it.each([
    ['2027-02-01', '2027-02-28'],
    ['2027-03-01', '2027-03-30'],
  ])('Jan 30 monthly clamps in February then returns to the 30th (today %s -> %s)', (today, e) => {
    expect(nextRenewal({ anchor: '2027-01-30', cycle: 'monthly' }, on(today), TORONTO)).toBe(e);
  });

  it.each([
    ['2026-02-01', '2026-04-30'],
    ['2026-05-01', '2026-07-31'],
  ])('quarterly from Jan 31 clamps without drift (today %s -> %s)', (today, expected) => {
    expect(nextRenewal({ anchor: '2026-01-31', cycle: 'quarterly' }, on(today), TORONTO)).toBe(
      expected,
    );
  });

  it('advances yearly on the same date', () => {
    expect(nextRenewal({ anchor: '2025-03-01', cycle: 'yearly' }, on('2026-12-24'), TORONTO)).toBe(
      '2027-03-01',
    );
  });

  it.each([
    ['2028-03-01', '2029-02-28'],
    ['2029-03-01', '2030-02-28'],
    ['2031-03-01', '2032-02-29'],
  ])(
    'Feb 29 yearly uses Feb 28 in common years and Feb 29 again in leap years (%s -> %s)',
    (t, e) => {
      expect(nextRenewal({ anchor: '2028-02-29', cycle: 'yearly' }, on(t), TORONTO)).toBe(e);
    },
  );

  it('advances custom cycles by cycleDays', () => {
    const today = on('2026-12-24');
    expect(
      nextRenewal({ anchor: '2026-12-01', cycle: 'custom', cycleDays: 10 }, today, TORONTO),
    ).toBe('2026-12-31');
    expect(
      nextRenewal({ anchor: '2026-11-30', cycle: 'custom', cycleDays: 45 }, today, TORONTO),
    ).toBe('2027-01-14');
  });

  it('advances a date many cycles in the past to the first date on or after today', () => {
    expect(nextRenewal({ anchor: '2020-01-31', cycle: 'monthly' }, on('2026-12-24'), TORONTO)).toBe(
      '2026-12-31',
    );
  });

  it('uses today in the user time zone, not UTC (Toronto evening is already tomorrow in UTC)', () => {
    const now = new Date('2027-01-01T03:00:00Z'); // 2026-12-31 22:00 in Toronto
    expect(nextRenewal({ anchor: '2026-12-31', cycle: 'monthly' }, now, TORONTO)).toBe(
      '2026-12-31',
    );
    expect(nextRenewal({ anchor: '2026-12-31', cycle: 'monthly' }, now, 'UTC')).toBe('2027-01-31');
  });

  it('uses today in the user time zone (Los Angeles late evening)', () => {
    const now = new Date('2027-02-01T07:30:00Z'); // 2027-01-31 23:30 in Los Angeles
    expect(nextRenewal({ anchor: '2027-01-31', cycle: 'monthly' }, now, LA)).toBe('2027-01-31');
  });

  it.each([null, undefined, 0, -7, 1.5])(
    'rejects a custom cycle with cycleDays %p',
    (cycleDays) => {
      expect(() =>
        nextRenewal(
          { anchor: '2026-12-01', cycle: 'custom', cycleDays },
          on('2026-12-24'),
          TORONTO,
        ),
      ).toThrow(RangeError);
    },
  );

  it.each(['2026-02-30', '2026/01/01', '2026-1-5', ''])('rejects the invalid date %p', (anchor) => {
    expect(() => nextRenewal({ anchor, cycle: 'monthly' }, on('2026-12-24'), TORONTO)).toThrow(
      RangeError,
    );
  });

  it('rejects an unknown time zone', () => {
    expect(() =>
      nextRenewal({ anchor: '2026-12-01', cycle: 'monthly' }, on('2026-12-24'), 'Mars/Base'),
    ).toThrow(RangeError);
  });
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

  it.each([-1, 1.5, Number.NaN])('rejects the price %p cents', (cents) => {
    expect(() => monthlyEquivalent(cad(cents), { cycle: 'monthly' })).toThrow(RangeError);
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
});
