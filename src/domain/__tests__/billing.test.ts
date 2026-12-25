import { monthlyEquivalent, nextRenewal, type Cycle } from '../billing';

const unknownCycle = 'daily' as unknown as Cycle;

const TORONTO = 'America/Toronto';
const LA = 'America/Los_Angeles';

// 17:00 UTC is the same calendar day in Toronto (12:00) and Los Angeles (09:00).
const on = (day: string) => new Date(`${day}T17:00:00Z`);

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
