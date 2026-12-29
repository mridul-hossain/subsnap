// Add/edit subscription form: values as the UI holds them, validation and mapping to the stored fields.
// Pure: the caller injects `today` (the user's local date). Error messages are codes the UI translates.
import { z } from 'zod';

import { isPlainDate, MAX_CYCLE_DAYS, type Cycle, type PlainDate } from './billing';
import type { Currency } from './money';

/** 99,999.99: a sane form maximum, far below what the database accepts. */
export const MAX_PRICE_CENTS = 9_999_999;
const MAX_NAME = 200;
const MAX_ID = 200;
const MAX_PRICE_TEXT = 32;

const formShape = z.object({
  serviceId: z.string().max(MAX_ID).nullable(),
  planId: z.string().max(MAX_ID).nullable(),
  customName: z.string(),
  price: z.string(),
  currency: z.enum(['CAD', 'USD']),
  cycle: z.enum(['weekly', 'monthly', 'quarterly', 'yearly', 'custom']),
  cycleDays: z.string(),
  nextRenewal: z.string(), // PlainDate | ''
  isTrial: z.boolean(),
  trialEnds: z.string(), // PlainDate | ''
});

export type FormValues = z.infer<typeof formShape>;

export type FormErrorCode =
  | 'nameRequired'
  | 'nameTooLong'
  | 'priceInvalid'
  | 'priceNegative'
  | 'priceTooHigh'
  | 'renewalRequired'
  | 'renewalPast'
  | 'cycleDaysInvalid'
  | 'trialEndRequired'
  | 'trialEndPast'
  | 'trialEndAfterRenewal';

/** The stored fields this form edits (structural, so the domain does not import the database types). */
export type SubscriptionFields = {
  serviceId: string | null;
  planId: string | null;
  customName: string | null;
  amountCents: number;
  currency: Currency;
  cycle: Cycle;
  cycleDays: number | null;
  nextRenewal: PlainDate;
  isTrial: boolean;
  trialEnds: PlainDate | null;
};

/** Typed price to integer cents; null when it is not a price or is ambiguous ("1,299"). */
export const parsePrice = (text: string): number | null => {
  const clean = text.trim().replace(/\s/g, ' '); // \s and trim include non-breaking spaces
  // Whole part (plain, or groups of 3 with one separator), then an optional decimal mark and 0-2 digits.
  // The whole part may be missing when a digit follows the mark (".99").
  const match = /^(\d+|[1-9]\d{0,2}([ .,])\d{3}(?:\2\d{3})*|(?=[.,]\d))(?:([.,])(\d{0,2}))?$/.exec(
    clean,
  );
  if (!match) return null;
  const [, whole = '', separator, decimalMark, decimals = ''] = match;
  if (separator && separator === decimalMark) return null;
  if (separator && separator !== ' ' && !decimalMark && whole.length <= 7) return null; // "1,299"
  const cents = Number(whole.replace(/\D/g, '') + decimals.padEnd(2, '0'));
  return Number.isSafeInteger(cents) ? cents : null;
};

const priceError = (text: string): FormErrorCode | null => {
  if (text.length > MAX_PRICE_TEXT) return 'priceInvalid';
  const cents = parsePrice(text);
  if (cents !== null) return cents > MAX_PRICE_CENTS ? 'priceTooHigh' : null;
  const negative = /^\s*[-\u2212](.*)$/.exec(text);
  return negative && parsePrice(negative[1] ?? '') !== null ? 'priceNegative' : 'priceInvalid';
};

const cycleDaysValid = (text: string) => {
  const days = /^\d+$/.test(text.trim()) ? Number(text) : 0;
  return days >= 1 && days <= MAX_CYCLE_DAYS;
};

/** `original` (edits only): its dates may stay as they are even when they are in the past. */
export const makeSubscriptionSchema = ({
  today,
  original,
}: {
  today: PlainDate;
  original?: Pick<SubscriptionFields, 'nextRenewal' | 'trialEnds'>;
}) =>
  formShape.superRefine((v, ctx) => {
    const fail = (field: keyof FormValues, message: FormErrorCode) =>
      ctx.addIssue({ code: 'custom', path: [field], message });

    const name = v.customName.trim();
    if (!name && v.serviceId === null) fail('customName', 'nameRequired');
    if (name.length > MAX_NAME) fail('customName', 'nameTooLong');

    const price = priceError(v.price);
    if (price) fail('price', price);

    if (v.cycle === 'custom' && !cycleDaysValid(v.cycleDays)) fail('cycleDays', 'cycleDaysInvalid');

    const hasRenewal = isPlainDate(v.nextRenewal);
    if (!hasRenewal) fail('nextRenewal', 'renewalRequired');
    else if (v.nextRenewal < today && v.nextRenewal !== original?.nextRenewal)
      fail('nextRenewal', 'renewalPast');

    if (!v.isTrial) return;
    if (!isPlainDate(v.trialEnds)) fail('trialEnds', 'trialEndRequired');
    else if (v.trialEnds < today && v.trialEnds !== original?.trialEnds)
      fail('trialEnds', 'trialEndPast');
    else if (hasRenewal && v.trialEnds > v.nextRenewal) fail('trialEnds', 'trialEndAfterRenewal');
  });

/**
 * For an edit: no billingAnchor, so updateSubscription re-anchors when the renewal, the cycle or a custom day count
 * changes.
 */
export const toSubscriptionInput = (values: FormValues): SubscriptionFields => {
  const amountCents = parsePrice(values.price);
  if (amountCents === null) throw new RangeError('Validate the form values first');
  // Cleared fields are null, not undefined: the database layer skips undefined and would keep the old value.
  return {
    serviceId: values.serviceId,
    planId: values.serviceId === null ? null : values.planId,
    customName: values.customName.trim() || null,
    amountCents,
    currency: values.currency,
    cycle: values.cycle,
    cycleDays: values.cycle === 'custom' ? Number(values.cycleDays) : null,
    nextRenewal: values.nextRenewal,
    isTrial: values.isTrial,
    trialEnds: values.isTrial ? values.trialEnds : null,
  };
};

/** For a new subscription: the first renewal date is also the billing anchor. */
export const toCreateInput = (
  values: FormValues,
): SubscriptionFields & { billingAnchor: PlainDate } => ({
  ...toSubscriptionInput(values),
  billingAnchor: values.nextRenewal,
});

/** Integer cents as price field text, without float math. `decimalMark` is the user's; parsePrice reads both. */
export const toPriceText = (cents: number, decimalMark: '.' | ','): string => {
  const digits = String(cents).padStart(3, '0');
  return `${digits.slice(0, -2)}${decimalMark}${digits.slice(-2)}`;
};

export const toFormValues = (s: SubscriptionFields, decimalMark: '.' | ',' = '.'): FormValues => ({
  serviceId: s.serviceId,
  planId: s.planId,
  customName: s.customName ?? '',
  price: toPriceText(s.amountCents, decimalMark),
  currency: s.currency,
  cycle: s.cycle,
  cycleDays: s.cycleDays === null ? '' : String(s.cycleDays),
  nextRenewal: s.nextRenewal,
  isTrial: s.isTrial,
  trialEnds: s.trialEnds ?? '',
});

export const emptyFormValues = (currency: Currency): FormValues => ({
  serviceId: null,
  planId: null,
  customName: '',
  price: '',
  currency,
  cycle: 'monthly',
  cycleDays: '',
  nextRenewal: '',
  isTrial: false,
  trialEnds: '',
});
