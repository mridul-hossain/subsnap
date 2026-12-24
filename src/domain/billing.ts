// Billing math: renewal dates, monthly equivalents, the waste number and reminder times.
// Pure and deterministic: callers inject `now` and the user's IANA time zone; nothing reads the clock.
//
// Types
// - PlainDate: a calendar date 'YYYY-MM-DD' with no time and no zone (matches the `date` columns).
// - Instants (`now`, reminder times) are JS Dates; local wall time comes from Intl with an explicit
//   timeZone, never from the process time zone.
//
// Rounding rule (monthlyEquivalent): exact rational math on integer cents, then round half up to the
// nearest cent once per subscription. Totals add the rounded per-subscription amounts, so a total
// always equals the sum of the rows shown.
//   weekly x52/12 | monthly x1 | quarterly /3 | yearly /12 | custom x365/12/cycleDays (365-day year)
import type { Currency, Money } from './money';

/** Calendar date 'YYYY-MM-DD' (no time, no zone). */
export type PlainDate = string;

export type Cycle = 'weekly' | 'monthly' | 'quarterly' | 'yearly' | 'custom';
export type SubscriptionStatus = 'active' | 'paused' | 'cancelled';
export type UsageStatus = 'daily' | 'weekly' | 'monthly' | 'rarely' | 'never' | 'unknown';

/** `cycleDays` is required (positive integer) when `cycle` is 'custom' and ignored otherwise. */
export type CycleSpec = { cycle: Cycle; cycleDays?: number | null };

/**
 * `anchor` is the billing date the user picked (its day of month, or Feb 29, is kept so monthly and
 * yearly renewals never drift). Occurrences are anchor + k cycles, each computed from the anchor
 * and clamped to the month end.
 */
export type RenewalInput = CycleSpec & { anchor: PlainDate };

export type WasteSubscription = CycleSpec & {
  id: string;
  price: Money;
  status: SubscriptionStatus;
  usageStatus: UsageStatus;
  deletedAt?: string | null;
};

/** First occurrence on or after today, where today is the date of `now` in `timeZone`. */
export const nextRenewal = (_input: RenewalInput, _now: Date, _timeZone: string): PlainDate => {
  throw new Error('not implemented');
};

/** Price per month in the same currency, integer cents, rounded as described above. */
export const monthlyEquivalent = (_price: Money, _cycle: CycleSpec): Money => {
  throw new Error('not implemented');
};

/**
 * Monthly spend on active, non-deleted subscriptions marked 'rarely' or 'never', plus 'unknown'
 * ones whose id is in `noMeasuredUse60d` (Android, with permission; the usage module builds this
 * set on the device). One total per currency.
 */
export const wasteTotal = (
  _subscriptions: readonly WasteSubscription[],
  _noMeasuredUse60d: ReadonlySet<string>,
): Partial<Record<Currency, number>> => {
  throw new Error('not implemented');
};

/** Instants at 09:00 local time in `timeZone`, N days before `renewal`, earliest first, no duplicates. */
export const reminderDates = (
  _renewal: PlainDate,
  _reminderDays: readonly number[],
  _timeZone: string,
): Date[] => {
  throw new Error('not implemented');
};
