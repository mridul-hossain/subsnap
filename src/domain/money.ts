// Money is always integer cents plus an ISO currency code. Never floats, never mixed currencies.
export type Currency = 'CAD' | 'USD';
export type Money = { cents: number; currency: Currency };

const MAX_CENTS = 2_147_483_647; // Postgres int, the type of subscriptions.amount_cents

export const assertCents = (cents: number) => {
  if (!Number.isSafeInteger(cents) || cents < 0 || cents > MAX_CENTS) {
    throw new RangeError(`Money must be integer cents from 0 to ${MAX_CENTS}, got ${cents}`);
  }
};

/** One total per currency; CAD and USD are never added together. */
export const sumByCurrency = (items: readonly Money[]): Partial<Record<Currency, number>> => {
  const totals: Partial<Record<Currency, number>> = {};
  for (const { cents, currency } of items) {
    assertCents(cents);
    totals[currency] = (totals[currency] ?? 0) + cents;
  }
  return totals;
};

export const formatMoney = ({ cents, currency }: Money, locale: string): string =>
  new Intl.NumberFormat(locale, { style: 'currency', currency }).format(cents / 100);
