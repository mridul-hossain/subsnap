// Billing math: renewal dates, monthly equivalents, the waste number and reminder times.
// Pure and deterministic: callers inject `now` and the user's IANA time zone; nothing reads the clock.
//
// Types
// - PlainDate: a calendar date 'YYYY-MM-DD' with no time and no zone (matches the `date` columns).
// - Instants (`now`, reminder times) are JS Dates; local dates come from Intl.DateTimeFormat#formatToParts with an
//   explicit timeZone, never from the process time zone. Hermes assumption (check on a device build):
//   Intl.DateTimeFormat on Android accepts IANA `timeZone` values and implements formatToParts.
//
// Rounding rule (monthlyEquivalent): exact integer math on cents, then round half up to the nearest
// cent once per subscription. Totals add the rounded per-subscription amounts, so a total always
// equals the sum of the rows shown.
//   weekly x52/12 | monthly x1 | quarterly /3 | yearly /12 | custom x365/12/cycleDays (365-day year)
import { assertCents, type Currency, type Money } from './money';

/** Calendar date 'YYYY-MM-DD' (no time, no zone). */
export type PlainDate = string;

export type Cycle = 'weekly' | 'monthly' | 'quarterly' | 'yearly' | 'custom';
export type SubscriptionStatus = 'active' | 'paused' | 'cancelled';
export type UsageStatus = 'daily' | 'weekly' | 'monthly' | 'rarely' | 'never' | 'unknown';

/** `cycleDays` is required (positive integer) when `cycle` is 'custom' and ignored otherwise. */
export type CycleSpec = { cycle: Cycle; cycleDays?: number | null };

/**
 * `anchor` is the billing date the user picked (`subscriptions.billing_anchor`). Its day of month,
 * or Feb 29, is kept so renewals never drift: occurrences are anchor + k cycles, each computed from
 * the anchor and clamped to the month end.
 */
export type RenewalInput = CycleSpec & { anchor: PlainDate };

export type WasteSubscription = CycleSpec & {
  id: string;
  price: Money;
  status: SubscriptionStatus;
  usageStatus: UsageStatus;
  isTrial: boolean;
  deletedAt?: string | null;
};

type Ymd = { y: number; m: number; d: number }; // m is 1-12

const DAY_MS = 86_400_000;
const MONTHS: Partial<Record<Cycle, number>> = { monthly: 1, quarterly: 3, yearly: 12 };
const CYCLES: readonly string[] = ['weekly', 'monthly', 'quarterly', 'yearly', 'custom'];
export const MAX_CYCLE_DAYS = 3660; // about 10 years

const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

const parseDate = (date: PlainDate): Ymd => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const [y, m, d] = match ? match.slice(1).map(Number) : [];
  // Before 1900 is rejected: Date.UTC maps years 0-99 to the 1900s.
  if (y === undefined || m === undefined || d === undefined || y < 1900 || m < 1 || m > 12) {
    throw new RangeError(`Invalid date: ${date}`);
  }
  if (d < 1 || d > daysInMonth(y, m)) throw new RangeError(`Invalid date: ${date}`);
  return { y, m, d };
};

/** True for a real calendar date 'YYYY-MM-DD' from 1900 on. */
export const isPlainDate = (date: string): boolean => {
  try {
    parseDate(date);
    return true;
  } catch {
    return false;
  }
};

/** Days since 1970-01-01 (UTC calendar, so no DST). */
const toEpochDay = ({ y, m, d }: Ymd) => Date.UTC(y, m - 1, d) / DAY_MS;

const fromEpochDay = (day: number): PlainDate => new Date(day * DAY_MS).toISOString().slice(0, 10);

/** Wall-clock fields of `instant` in `timeZone`; throws RangeError for an unknown zone. */
const partsIn = (instant: Date, timeZone: string) => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value);
  // % 24: some engines print midnight as 24 even with h23
  return {
    y: get('year'),
    m: get('month'),
    d: get('day'),
    hour: get('hour') % 24,
    minute: get('minute'),
    second: get('second'),
  };
};

/** The calendar date of `now` in `timeZone`; throws RangeError for an unknown zone. */
export const localDate = (now: Date, timeZone: string): PlainDate =>
  fromEpochDay(toEpochDay(partsIn(now, timeZone)));

const addMonths = (a: Ymd, months: number): Ymd => {
  const index = a.y * 12 + (a.m - 1) + months;
  const y = Math.floor(index / 12);
  const m = (index % 12) + 1;
  return { y, m, d: Math.min(a.d, daysInMonth(y, m)) };
};

/** Validates the cycle; returns its length in days for weekly and custom, undefined otherwise. */
const cycleDays = ({ cycle, cycleDays: days }: CycleSpec): number | undefined => {
  if (!CYCLES.includes(cycle)) throw new RangeError('Unknown cycle');
  if (cycle === 'weekly') return 7;
  if (cycle !== 'custom') return undefined;
  if (typeof days !== 'number' || !Number.isInteger(days) || days <= 0) {
    throw new RangeError(`Custom cycle needs positive integer cycleDays, got ${days}`);
  }
  if (days > MAX_CYCLE_DAYS) {
    throw new RangeError(`Custom cycleDays must be at most ${MAX_CYCLE_DAYS}, got ${days}`);
  }
  return days;
};

/** First occurrence on or after today, where today is the date of `now` in `timeZone`. */
export const nextRenewal = (input: RenewalInput, now: Date, timeZone: string): PlainDate => {
  const anchor = parseDate(input.anchor);
  const step = cycleDays(input);
  const local = partsIn(now, timeZone);
  const today = toEpochDay(local);
  const start = toEpochDay(anchor);
  if (start >= today) return input.anchor;

  if (step !== undefined) return fromEpochDay(start + Math.ceil((today - start) / step) * step);

  const months = MONTHS[input.cycle] as number;
  // Start at the last occurrence in or before today's month, then step forward (at most twice).
  let k = Math.floor((local.y * 12 + local.m - (anchor.y * 12 + anchor.m)) / months);
  while (toEpochDay(addMonths(anchor, k * months)) < today) k += 1;
  return fromEpochDay(toEpochDay(addMonths(anchor, k * months)));
};

/** Round half up of numerator / denominator for non-negative safe integers (floor makes it exact). */
const divRound = (numerator: number, denominator: number) =>
  Math.floor((2 * numerator + denominator) / (2 * denominator));

/** Price per month in the same currency, integer cents, rounded as described above. */
export const monthlyEquivalent = (price: Money, spec: CycleSpec): Money => {
  assertCents(price.cents);
  cycleDays(spec);
  const { cents, currency } = price;
  const ratios: Record<Cycle, () => [number, number]> = {
    weekly: () => [cents * 52, 12],
    monthly: () => [cents, 1],
    quarterly: () => [cents, 3],
    yearly: () => [cents, 12],
    custom: () => [cents * 365, 12 * (cycleDays(spec) as number)],
  };
  const [numerator, denominator] = ratios[spec.cycle]();
  return { cents: divRound(numerator, denominator), currency };
};

/**
 * Monthly spend on active, non-deleted, non-trial subscriptions marked 'rarely' or 'never', plus
 * 'unknown' ones whose id is in `noMeasuredUse60d` (Android, with permission; the usage module builds
 * this set on the device). Phone non-use never overrides the user's own answer. One total per
 * currency, with a key only when its total is > 0 (rows whose monthly equivalent is 0 are skipped).
 */
export const wasteTotal = (
  subscriptions: readonly WasteSubscription[],
  noMeasuredUse60d: ReadonlySet<string>,
): Partial<Record<Currency, number>> => {
  // Not sumByCurrency: a monthly equivalent may exceed the DB int cap that it enforces per item.
  // monthlyEquivalent already validates each stored price.
  const totals: Partial<Record<Currency, number>> = {};
  for (const s of subscriptions) {
    const wasted =
      s.status === 'active' &&
      !s.deletedAt &&
      !s.isTrial &&
      (s.usageStatus === 'rarely' ||
        s.usageStatus === 'never' ||
        (s.usageStatus === 'unknown' && noMeasuredUse60d.has(s.id)));
    if (!wasted) continue;
    const { cents, currency } = monthlyEquivalent(s.price, s);
    if (cents > 0) totals[currency] = (totals[currency] ?? 0) + cents;
  }
  return totals;
};

const REMINDER_HOUR = 9;

/** UTC instant of `hour`:00 local time on `date` in `timeZone` (two passes settle DST offsets). */
const localTimeToInstant = (date: Ymd, hour: number, timeZone: string): Date => {
  const wall = Date.UTC(date.y, date.m - 1, date.d, hour);
  const offset = (instant: number) => {
    const p = partsIn(new Date(instant), timeZone);
    return Date.UTC(p.y, p.m - 1, p.d, p.hour, p.minute, p.second) - instant;
  };
  const first = wall - offset(wall);
  return new Date(wall - offset(first));
};

/** Instants at 09:00 local time in `timeZone`, N days before `renewal`, earliest first, no duplicates. */
export const reminderDates = (
  renewal: PlainDate,
  reminderDays: readonly number[],
  timeZone: string,
): Date[] => {
  const day = toEpochDay(parseDate(renewal));
  partsIn(new Date(0), timeZone); // validates the zone even when there are no reminder days
  for (const n of reminderDays) {
    if (!Number.isInteger(n) || n < 0) {
      throw new RangeError(`Reminder days must be non-negative integers, got ${n}`);
    }
  }
  return [...new Set(reminderDays)]
    .sort((a, b) => b - a)
    .map((n) => localTimeToInstant(parseDate(fromEpochDay(day - n)), REMINDER_HOUR, timeZone));
};
