import { searchCatalog } from '../catalog';

const svc = (name: string, ...regions: string[]) => ({
  name,
  regions: regions.length ? regions : ['CA', 'US'],
});
const names = (services: ReturnType<typeof svc>[], query: string, region: 'CA' | 'US' = 'CA') =>
  searchCatalog(services, query, region).map((s) => s.name);

describe('searchCatalog', () => {
  it('needs 2 letters or digits after trimming', () => {
    for (const q of ['', ' n ', '+', '--', 'n.']) expect(names([svc('Netflix')], q)).toEqual([]);
    expect(names([svc('Netflix')], ' ne ')).toEqual(['Netflix']);
  });

  it('counts the 2 letters before "+" reads as "plus"', () => {
    const services = [svc('T+'), svc('T Plus'), svc('TV+')];
    for (const q of ['t+', ' t + ', 't++']) expect(names(services, q)).toEqual([]);
    expect(names(services, 'tv+')).toEqual(['TV+']);
  });

  it('searches only the first 200 characters of the query', () => {
    expect(names([svc('Netflix')], `${'net'.padEnd(200)}zzz`)).toEqual(['Netflix']);
    expect(names([svc('Netflix')], `${'net'.padEnd(199)}zzz`)).toEqual([]);
  });

  it.each([
    ['hydro que', 'Hydro-Québec'],
    ['HYDRO-QUÉ', 'Hydro-Québec'],
    ['hydroquebec', 'Hydro-Québec'],
    ['disney+', 'Disney+'],
    ['disney plus', 'Disney+'],
    ['kobo+', 'Kobo Plus'],
    ['att', 'AT&T'],
    ['at&t', 'AT&T'],
    ['tou tv', 'ICI TOU.TV'],
    ['hulu live', 'Hulu + Live TV'],
  ])('%j finds %s', (query, name) => {
    expect(names([svc(name), svc('Crunchyroll')], query)).toEqual([name]);
  });

  it('ranks name start, then word start, then elsewhere; the region only within a level', () => {
    const services = [
      svc('Compass'),
      svc('Game Pass', 'US'),
      svc('Bus Pass', 'CA'),
      svc('Pass Two', 'CA'),
      svc('Passport', 'US'),
      svc('Pass One', 'CA'),
    ];
    const ca = ['Pass One', 'Pass Two', 'Passport', 'Bus Pass', 'Game Pass', 'Compass'];
    expect(names(services, 'pass')).toEqual(ca);
    const us = ['Passport', 'Pass One', 'Pass Two', 'Game Pass', 'Bus Pass', 'Compass'];
    expect(names(services, 'pass', 'US')).toEqual(us);
  });

  it('returns at most 8 and leaves the input order alone', () => {
    const services = Array.from({ length: 10 }, (_, i) => svc(`Test ${9 - i}`));
    expect(names(services, 'test')).toEqual([0, 1, 2, 3, 4, 5, 6, 7].map((i) => `Test ${i}`));
    expect(services[0]?.name).toBe('Test 9');
  });
});
