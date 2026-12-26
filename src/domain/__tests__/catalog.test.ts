import { CATALOG_MAX_AGE_MS, isCatalogStale } from '../catalog';

const NOW = new Date('2026-12-26T12:00:00.000Z');
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();

describe('isCatalogStale', () => {
  it('is 7 days', () => {
    expect(CATALOG_MAX_AGE_MS).toBe(7 * 24 * 60 * 60 * 1000);
  });

  it('is fresh from the fetch until just under 7 days', () => {
    expect(isCatalogStale(ago(0), NOW)).toBe(false);
    expect(isCatalogStale(ago(CATALOG_MAX_AGE_MS - 1), NOW)).toBe(false);
  });

  it('is stale at 7 days and after', () => {
    expect(isCatalogStale(ago(CATALOG_MAX_AGE_MS), NOW)).toBe(true);
    expect(isCatalogStale(ago(CATALOG_MAX_AGE_MS * 10), NOW)).toBe(true);
  });

  it('is stale with no cache, an unreadable time, or a fetch time in the future (clock moved back)', () => {
    expect(isCatalogStale(null, NOW)).toBe(true);
    expect(isCatalogStale('not a date', NOW)).toBe(true);
    expect(isCatalogStale(ago(-1), NOW)).toBe(true);
  });
});
