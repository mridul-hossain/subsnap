import { monthlyEquivalent, nextRenewal } from '../billing';

const TORONTO = 'America/Toronto';
const LA = 'America/Los_Angeles';

// 17:00 UTC is the same calendar day in Toronto (12:00) and Los Angeles (09:00).
const on = (day: string) => new Date(`${day}T17:00:00Z`);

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
