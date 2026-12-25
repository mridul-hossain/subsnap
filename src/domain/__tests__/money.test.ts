import { formatMoney, sumByCurrency, type Money } from '../money';

describe('sumByCurrency', () => {
  it('keeps CAD and USD in separate totals', () => {
    const items: Money[] = [
      { cents: 1599, currency: 'CAD' },
      { cents: 999, currency: 'USD' },
      { cents: 401, currency: 'CAD' },
    ];
    expect(sumByCurrency(items)).toEqual({ CAD: 2000, USD: 999 });
  });

  it('returns an empty object for no items', () => {
    expect(sumByCurrency([])).toEqual({});
  });

  it('rejects non-integer or negative cents', () => {
    expect(() => sumByCurrency([{ cents: 1.5, currency: 'CAD' }])).toThrow(RangeError);
    expect(() => sumByCurrency([{ cents: -1, currency: 'USD' }])).toThrow(RangeError);
  });

  it('accepts up to the DB int maximum and rejects anything larger or unsafe', () => {
    expect(sumByCurrency([{ cents: 2147483647, currency: 'CAD' }])).toEqual({ CAD: 2147483647 });
    for (const cents of [2147483648, Number.MAX_SAFE_INTEGER + 2, Number.POSITIVE_INFINITY]) {
      expect(() => sumByCurrency([{ cents, currency: 'CAD' }])).toThrow(RangeError);
    }
  });
});

describe('formatMoney', () => {
  it('formats en-CA with the currency', () => {
    expect(formatMoney({ cents: 123456, currency: 'CAD' }, 'en-CA')).toBe('$1,234.56');
  });

  it('formats fr-CA with a trailing symbol', () => {
    // fr-CA uses no-break spaces as the group separator and before the symbol
    expect(formatMoney({ cents: 123456, currency: 'CAD' }, 'fr-CA').replace(/\s/g, ' ')).toBe(
      '1 234,56 $',
    );
  });

  it('marks USD explicitly in Canadian locales', () => {
    expect(formatMoney({ cents: 500, currency: 'USD' }, 'en-CA')).toBe('US$5.00');
  });
});
