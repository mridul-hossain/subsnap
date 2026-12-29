// Service catalog: when the cache needs a refresh, and name search. Pure: the caller passes `now`.

/** The catalog cache is refreshed at launch once it is this old (7 days). */
export const CATALOG_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** True with no cache, an unreadable time, a time in the future (clock moved back) or an age of 7 days or more. */
export function isCatalogStale(fetchedAt: string | null, now: Date): boolean {
  const age = now.getTime() - Date.parse(fetchedAt ?? '');
  return !(age >= 0 && age < CATALOG_MAX_AGE_MS);
}

const MAX_RESULTS = 8;
const MAX_QUERY = 200;

/** Lower-case words without accents or punctuation; a "+" that ends a word reads as "plus" ("Disney+"). */
const toWords = (text: string): string[] =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/([a-z0-9])\+/g, '$1 plus ')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/** 0: start of the name, 1: start of a later word, 2: elsewhere, -1: no match. Spaces are optional ("att"). */
const matchLevel = (name: string[], query: string[]): number => {
  const start = name.findIndex((_, i) => name.slice(i).join('').startsWith(query.join('')));
  if (start >= 0) return Math.min(start, 1);
  return name.join(' ').includes(query.join(' ')) ? 2 : -1;
};

/** Up to 8 services by match level, then sold in `region`, then name. Nothing below 2 typed letters or digits. */
export function searchCatalog<T extends { name: string; regions: readonly string[] }>(
  services: readonly T[],
  query: string,
  region: 'CA' | 'US',
): T[] {
  const typed = query.slice(0, MAX_QUERY);
  // Counted without "+", which toWords expands to "plus".
  if (toWords(typed.replace(/\+/g, ' ')).join('').length < 2) return [];
  const words = toWords(typed);
  return services
    .map((service) => {
      const name = toWords(service.name);
      const abroad = service.regions.includes(region) ? 0 : 1;
      return { service, key: name.join(' '), level: matchLevel(name, words), abroad };
    })
    .filter((m) => m.level >= 0)
    .sort((a, b) => a.level - b.level || a.abroad - b.abroad || (a.key < b.key ? -1 : 1))
    .slice(0, MAX_RESULTS)
    .map((m) => m.service);
}
