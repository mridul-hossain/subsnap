import { CATALOG_MAX_AGE_MS, isCatalogStale } from '../catalog';

const NOW = new Date('2026-12-26T12:00:00.000Z');
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();

describe('isCatalogStale edges', () => {
  it('turns stale at exactly 7 days, not 1 ms before', () => {
    expect(isCatalogStale(ago(CATALOG_MAX_AGE_MS - 1), NOW)).toBe(false);
    expect(isCatalogStale(ago(CATALOG_MAX_AGE_MS), NOW)).toBe(true);
    expect(isCatalogStale(ago(CATALOG_MAX_AGE_MS + 1), NOW)).toBe(true);
  });

  it('is stale 1 ms in the future and far in the future', () => {
    expect(isCatalogStale(ago(-1), NOW)).toBe(true);
    expect(isCatalogStale('2099-01-01T00:00:00.000Z', NOW)).toBe(true);
  });

  it.each([null, '', ' ', 'not a date', '2026-13-01T00:00:00.000Z', 'NaN'])(
    'is stale for %j',
    (fetchedAt) => {
      expect(isCatalogStale(fetchedAt, NOW)).toBe(true);
    },
  );

  it('compares instants, not local clock text (offsets and DST do not matter)', () => {
    // 6 days 23 h ago, written with a Toronto offset.
    expect(isCatalogStale('2026-12-19T08:00:00.000-05:00', NOW)).toBe(false);
    // Spans the 2026-11-01 DST change: 7 days of real time is still 7 days.
    const after = new Date('2026-11-04T12:00:00.000Z');
    expect(isCatalogStale('2026-10-28T12:00:00.000Z', after)).toBe(true);
    expect(isCatalogStale('2026-10-28T12:00:00.001Z', after)).toBe(false);
  });

  it('is stale when now is an invalid Date', () => {
    expect(isCatalogStale(ago(0), new Date(NaN))).toBe(true);
  });
});
