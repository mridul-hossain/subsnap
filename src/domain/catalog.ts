// When the cached service catalog needs a refresh. Pure: the caller passes `now`.

/** The catalog cache is refreshed at launch once it is this old (7 days). */
export const CATALOG_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** True with no cache, an unreadable time, a time in the future (clock moved back) or an age of 7 days or more. */
export function isCatalogStale(fetchedAt: string | null, now: Date): boolean {
  const age = now.getTime() - Date.parse(fetchedAt ?? '');
  return !(age >= 0 && age < CATALOG_MAX_AGE_MS);
}
