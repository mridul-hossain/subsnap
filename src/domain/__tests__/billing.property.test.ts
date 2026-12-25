import * as fc from 'fast-check';

import {
  monthlyEquivalent,
  nextRenewal,
  reminderDates,
  wasteTotal,
  type Cycle,
  type CycleSpec,
  type WasteSubscription,
} from '../billing';
import type { Currency } from '../money';

// Fixed seed so CI runs are reproducible; a failure prints the seed, path and shrunk counterexample.
// Generators stay inside the input checks: years >= 1900, cycleDays <= 3660, cents <= 2^31 - 1.
fc.configureGlobal({ seed: 20261225, numRuns: 200 });

const check = <T>(arb: fc.Arbitrary<T>, predicate: (value: T) => void) =>
  fc.assert(fc.property(arb, predicate));

const w = <T>(weight: number, arbitrary: fc.Arbitrary<T>) => ({ weight, arbitrary });
const int = (min: number, max: number) => fc.integer({ min, max });

// Offsets from -11 to +14, half-hour zones, DST in North America, Australia and Europe.
const ZONES = [
  ...'America/Toronto America/Los_Angeles America/Vancouver America/Halifax'.split(' '),
  ...'America/St_Johns America/Montreal Asia/Kolkata Australia/Lord_Howe'.split(' '),
  ...'Europe/London Pacific/Kiritimati Pacific/Pago_Pago UTC'.split(' '),
];

const MONTH_STEP: Partial<Record<Cycle, number>> = { monthly: 1, quarterly: 3, yearly: 12 };
const DAY_MS = 86_400_000;

type Ymd = { y: number; m: number; d: number };

const dim = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const pad = (n: number, width = 2) => String(n).padStart(width, '0');
const fmt = ({ y, m, d }: Ymd) => `${pad(y, 4)}-${pad(m)}-${pad(d)}`;
const parse = (s: string): Ymd => {
  const [y, m, d] = s.split('-').map(Number) as [number, number, number];
  return { y, m, d };
};
const epochDay = ({ y, m, d }: Ymd) => Date.UTC(y, m - 1, d) / DAY_MS;
const fromEpochDay = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);
const jan1 = (y: number) => new Date(Date.UTC(y, 0, 1));

/** Local date and time of `instant` in `timeZone`, read independently through Intl. */
const wall = (instant: Date, timeZone: string) => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return {
    date: fmt({ y: get('year'), m: get('month'), d: get('day') }),
    time: `${pad(get('hour') % 24)}:${pad(get('minute'))}:${pad(get('second'))}`,
  };
};

/** anchor + n months, day clamped to the month end (the spec's no-drift rule). */
const addMonths = (a: Ymd, n: number): Ymd => {
  const index = a.y * 12 + (a.m - 1) + n;
  const y = Math.floor(index / 12);
  const m = (index % 12) + 1;
  return { y, m, d: Math.min(a.d, dim(y, m)) };
};

/** Dates biased to month ends (half in the last 4 days) and Feb 29 in leap years. */
const ymdArb = (fromYear: number, toYear: number): fc.Arbitrary<Ymd> =>
  fc
    .tuple(
      fc.oneof(w(3, fc.constantFrom(2000, 2024, 2028, 2032)), w(17, int(fromYear, toYear))),
      fc.oneof(w(1, fc.constant(2)), w(4, int(1, 12))),
    )
    .chain(([y, m]) =>
      fc.oneof(int(dim(y, m) - 3, dim(y, m)), int(1, dim(y, m))).map((d) => ({ y, m, d })),
    );

const specArb: fc.Arbitrary<CycleSpec> = fc.oneof(
  w(
    4,
    fc.constantFrom('weekly', 'monthly', 'quarterly', 'yearly').map((cycle) => ({ cycle })),
  ),
  w(
    1,
    fc
      .oneof(w(8, int(1, 400)), w(2, int(401, 3660)))
      .map((cycleDays) => ({ cycle: 'custom' as const, cycleDays })),
  ),
);

const currencyArb: fc.Arbitrary<Currency> = fc.constantFrom('CAD', 'USD');

describe('nextRenewal properties', () => {
  const arb = fc
    .date({ min: jan1(2000), max: jan1(2045), noInvalidDate: true })
    .chain((now) =>
      fc.record({
        now: fc.constant(now),
        // A quarter of the anchors sit within a few days of now, to hit the "today" boundary.
        anchor: fc.oneof(
          w(
            1,
            int(-3, 3).map((k) => fromEpochDay(Math.floor(now.getTime() / DAY_MS) + k)),
          ),
          w(3, ymdArb(1995, 2045).map(fmt)),
        ),
        spec: specArb,
        zone: fc.constantFrom(...ZONES),
      }),
    )
    .map(({ spec, ...rest }) => ({ ...rest, ...spec }));

  type Input = typeof arb extends fc.Arbitrary<infer T> ? T : never;

  const run = ({ anchor, cycle, cycleDays, now, zone }: Input) => ({
    result: nextRenewal({ anchor, cycle, cycleDays }, now, zone),
    today: wall(now, zone).date,
  });

  it('is a valid date on or after today in the given time zone', () => {
    check(arb, (input) => {
      const { result, today } = run(input);
      expect(result).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(fmt(parse(result))).toBe(fromEpochDay(epochDay(parse(result))));
      expect(result >= today).toBe(true);
    });
  });

  it('returns the anchor itself when the anchor is today or later', () => {
    check(arb, (input) => {
      const { result, today } = run(input);
      if (input.anchor >= today) expect(result).toBe(input.anchor);
    });
  });

  it('is an occurrence of the anchor whose previous occurrence is before today', () => {
    check(arb, (input) => {
      const { result, today } = run(input);
      if (input.anchor >= today) return;
      const anchor = parse(input.anchor);
      const months = MONTH_STEP[input.cycle];
      if (months === undefined) {
        const step = input.cycle === 'weekly' ? 7 : (input.cycleDays as number);
        const days = epochDay(parse(result)) - epochDay(anchor);
        expect(days % step).toBe(0);
        expect(fromEpochDay(epochDay(parse(result)) - step) < today).toBe(true);
        return;
      }
      const r = parse(result);
      const elapsed = r.y * 12 + r.m - (anchor.y * 12 + anchor.m);
      expect(elapsed % months).toBe(0);
      expect(fmt(addMonths(anchor, elapsed))).toBe(result);
      expect(fmt(addMonths(anchor, elapsed - months)) < today).toBe(true);
    });
  });

  it('keeps the anchor day of month unless the month is shorter', () => {
    check(arb, (input) => {
      if (MONTH_STEP[input.cycle] === undefined) return;
      const { result } = run(input);
      const anchor = parse(input.anchor);
      const r = parse(result);
      expect(r.d).toBe(Math.min(anchor.d, dim(r.y, r.m)));
    });
  });
});

describe('monthlyEquivalent properties', () => {
  // [times, divide by] per cycle, written out from the spec.
  const RATIO = { weekly: [52, 12], monthly: [1, 1], quarterly: [1, 3], yearly: [1, 12] } as const;
  const ratio = (cents: number, spec: CycleSpec): [number, number] => {
    if (spec.cycle === 'custom') return [cents * 365, 12 * (spec.cycleDays as number)];
    const [times, by] = RATIO[spec.cycle];
    return [cents * times, by];
  };

  // Mostly everyday prices, sometimes free, sometimes up to the DB int maximum.
  const arb = fc.record({
    cents: fc.oneof(
      w(1, fc.constant(0)),
      w(7, int(1, 50_000)),
      w(2, int(0, 2_147_483_647)),
      w(1, fc.constant(2_147_483_647)),
    ),
    currency: currencyArb,
    spec: specArb,
  });

  it('returns non-negative integer cents in the same currency', () => {
    check(arb, ({ cents, currency, spec }) => {
      const result = monthlyEquivalent({ cents, currency }, spec);
      expect(Number.isInteger(result.cents)).toBe(true);
      expect(result.cents).toBeGreaterThanOrEqual(0);
      expect(result.currency).toBe(currency);
    });
  });

  it('rounds the exact ratio half up to the nearest cent', () => {
    check(arb, ({ cents, currency, spec }) => {
      const { cents: out } = monthlyEquivalent({ cents, currency }, spec);
      const [numerator, denominator] = ratio(cents, spec);
      // out = floor(n / d + 1/2), the half-up rounding  <=>  -d < 2(out*d - n) <= d
      const twiceError = 2 * (out * denominator - numerator);
      expect(twiceError).toBeGreaterThan(-denominator);
      expect(twiceError).toBeLessThanOrEqual(denominator);
    });
  });
});

describe('wasteTotal properties', () => {
  const USAGE = ['daily', 'weekly', 'monthly', 'rarely', 'never', 'unknown'] as const;

  const subArb = (id: string): fc.Arbitrary<WasteSubscription> =>
    fc
      .record({
        price: fc.record({
          // Up to the DB int maximum: totals of monthly equivalents may pass it (S2-1b fix).
          cents: fc.oneof(
            w(1, fc.constant(0)),
            w(7, int(1, 100_000)),
            w(2, int(0, 2_147_483_647)),
            w(1, fc.constant(2_147_483_647)),
          ),
          currency: currencyArb,
        }),
        spec: specArb,
        status: fc.oneof(
          w(7, fc.constant('active' as const)),
          w(3, fc.constantFrom('paused' as const, 'cancelled' as const)),
        ),
        usageStatus: fc.constantFrom(...USAGE),
        isTrial: fc.oneof(w(1, fc.constant(true)), w(4, fc.constant(false))),
        deletedAt: fc.oneof(
          w(3, fc.constant('2026-12-01T10:00:00Z')),
          w(17, fc.constantFrom(null, undefined)),
        ),
      })
      .map(({ spec, ...rest }) => ({ id, ...rest, ...spec }));

  /** The spec, written out: which rows count as waste. */
  const counted = (s: WasteSubscription, noUse: ReadonlySet<string>) =>
    s.status === 'active' &&
    !s.deletedAt &&
    !s.isTrial &&
    (s.usageStatus === 'rarely' ||
      s.usageStatus === 'never' ||
      (s.usageStatus === 'unknown' && noUse.has(s.id)));

  /** A row that must never count: one reason picked at random, on top of a random row. */
  const ignoredArb = fc
    .tuple(
      subArb('sub-extra'),
      int(0, 5),
      fc.constantFrom('never' as const, 'rarely' as const, 'unknown' as const),
      fc.constantFrom('daily' as const, 'weekly' as const, 'monthly' as const),
    )
    .map(([sub, reason, unused, used]): WasteSubscription => {
      const base = { ...sub, status: 'active' as const, isTrial: false, deletedAt: null };
      return [
        { ...base, status: 'paused' as const },
        { ...base, status: 'cancelled' as const },
        { ...base, deletedAt: '2026-11-30T23:59:59Z' },
        { ...base, isTrial: true, usageStatus: unused },
        { ...base, usageStatus: used },
        { ...base, usageStatus: 'unknown' as const },
      ][reason] as WasteSubscription;
    });

  const arb = fc
    .tuple(
      fc
        .array(fc.constant(null), { maxLength: 12 })
        .chain((slots) => fc.tuple(...slots.map((_, i) => subArb(`sub-${i}`)))),
      ignoredArb,
    )
    .chain(([subs, ignored]) =>
      fc.record({
        subs: fc.constant(subs),
        // The phone reports some of our ids (any usage status) plus ids we do not have.
        noUse: fc.tuple(fc.subarray(subs.map((s) => s.id)), fc.boolean()).map(([ids, extra]) => [
          ...ids,
          'sub-unknown-to-us',
          // Phone non-use can be reported for the extra row too, unless it is the unknown-usage reason.
          ...(extra && ignored.usageStatus !== 'unknown' ? [ignored.id] : []),
        ]),
        ignored: fc.constant(ignored),
        at: int(0, subs.length),
      }),
    );

  it('totals each currency as the sum of the counted rows monthly equivalents', () => {
    check(arb, ({ subs, noUse }) => {
      const set = new Set(noUse);
      const result = wasteTotal(subs, set);
      for (const currency of ['CAD', 'USD'] as const) {
        const expected = subs
          .filter((s) => counted(s, set) && s.price.currency === currency)
          .reduce((sum, s) => sum + monthlyEquivalent(s.price, s).cents, 0);
        expect(result[currency] ?? 0).toBe(expected);
      }
    });
  });

  it('has a currency key only when its total is above zero', () => {
    check(arb, ({ subs, noUse }) => {
      for (const [currency, total] of Object.entries(wasteTotal(subs, new Set(noUse)))) {
        expect(['CAD', 'USD']).toContain(currency);
        expect(total).toBeGreaterThan(0);
      }
    });
  });

  it('never changes when a non-counted subscription is added', () => {
    check(arb, ({ subs, noUse, ignored, at }) => {
      const set = new Set(noUse);
      expect(counted(ignored, set)).toBe(false);
      const withIgnored = [...subs.slice(0, at), ignored, ...subs.slice(at)];
      expect(wasteTotal(withIgnored, set)).toEqual(wasteTotal(subs, set));
    });
  });
});

describe('reminderDates properties', () => {
  const arb = fc.record({
    // Renewals near DST changes (March, October, November, April) come up often.
    renewal: fc
      .oneof(
        w(3, ymdArb(1995, 2045)),
        w(2, fc.record({ y: int(1995, 2045), m: fc.constantFrom(3, 4, 10, 11), d: int(1, 28) })),
      )
      .map(fmt),
    days: fc.array(fc.oneof(w(7, int(0, 14)), w(3, int(0, 400))), { maxLength: 8 }),
    zone: fc.constantFrom(...ZONES),
  });

  it('shows 09:00:00 in the given time zone for every reminder', () => {
    check(arb, ({ renewal, days, zone }) => {
      for (const reminder of reminderDates(renewal, days, zone)) {
        expect(wall(reminder, zone).time).toBe('09:00:00');
      }
    });
  });

  it('is sorted, has no duplicates and gives one reminder per distinct day count', () => {
    check(arb, ({ renewal, days, zone }) => {
      const times = reminderDates(renewal, days, zone).map((d) => d.getTime());
      expect(times).toHaveLength(new Set(days).size);
      for (let i = 1; i < times.length; i += 1) {
        expect(times[i]).toBeGreaterThan(times[i - 1] as number);
      }
    });
  });

  it('falls on the renewal day minus each day count, never after the renewal day', () => {
    check(arb, ({ renewal, days, zone }) => {
      const local = reminderDates(renewal, days, zone).map((d) => wall(d, zone).date);
      for (const date of local) expect(date <= renewal).toBe(true);
      const expected = [...new Set(days)]
        .sort((a, b) => b - a)
        .map((n) => fromEpochDay(epochDay(parse(renewal)) - n));
      expect(local).toEqual(expected);
    });
  });
});
