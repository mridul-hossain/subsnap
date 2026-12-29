// Edge cases on top of catalog.search.test.ts: wildcards and symbols, accents, regions, and the real catalog names.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { searchCatalog } from '../catalog';

const svc = (name: string, regions = ['CA', 'US']) => ({ name, regions });
const names = (list: string[], query: string) =>
  searchCatalog(
    list.map((n) => svc(n)),
    query,
    'CA',
  ).map((s) => s.name);

it.each([
  '%%',
  '__',
  '%_%',
  'ne%lix',
  'n_tflix',
  '.*',
  '[a-z]',
  '\\',
  "' OR 1=1 --",
  '日本',
  '🎬🎬',
])('treats %j as text, not as a pattern', (query) => {
  expect(names(['Netflix', 'Crave'], query)).toEqual([]);
});

it.each([
  ['VIDEOTRON', 'Vidéotron'],
  ['vide\u0301o', 'Vidéotron'], // decomposed accent, as some keyboards send it
  ['l’équipe', "L'Équipe"],
  ['lequipe', "L'Équipe"],
  ['mcdo', "McDonald's"],
  ['\u00a0net\u202f', 'Netflix'],
  ['net  flix', 'Netflix'],
  ['1p', '1Password'],
])('%j finds %s', (query, name) => {
  expect(names([name, 'Spotify'], query)).toEqual([name]);
});

it('finds nothing for "+" alone, and survives a cut through an accent or an emoji', () => {
  for (const q of ['++', '+ +', '+'.repeat(300), 'e\u0301+'])
    expect(names(['T+', 'E+'], q)).toEqual([]);
  // The 200th character is the last one kept: the "e" stays, its accent or half the emoji goes.
  expect(names(['Vidéotron'], `${' '.repeat(196)}vide\u0301`)).toEqual(['Vidéotron']);
  expect(names(['Vidéotron'], `${' '.repeat(195)}vide\u{1F3AC}`)).toEqual(['Vidéotron']);
});

it('keeps services sold only in the other region, last within a level', () => {
  const list = [svc('Hulu', ['US']), svc('Hulu Clone', ['CA']), svc('Hulu None', [])];
  const found = searchCatalog(list, 'hulu', 'CA').map((s) => s.name);
  expect(found).toEqual(['Hulu Clone', 'Hulu', 'Hulu None']);
});

it('the limit of 8 drops the weakest matches, not the last ones in the list', () => {
  const weak = Array.from({ length: 10 }, (_, i) => `Compass ${i}`);
  expect(names([...weak, 'Bus Pass', 'Pass'], 'pass').slice(0, 2)).toEqual(['Pass', 'Bus Pass']);
});

it('returns the same service objects, and nothing for an empty catalog', () => {
  const service = { ...svc('Netflix'), id: 'netflix' };
  expect(searchCatalog([service], 'net', 'US')[0]).toBe(service);
  expect(searchCatalog([], 'net', 'CA')).toEqual([]);
});

describe('the seeded catalog', () => {
  const seed = readFileSync(join(__dirname, '../../../supabase/seed.sql'), 'utf8');
  const services = [
    ...seed.matchAll(/^ {2}\('[^']+', '((?:[^']|'')+)', '[^']+', '\{([A-Z,]+)\}'/gm),
  ].map((m) => svc((m[1] ?? '').replace(/''/g, "'"), (m[2] ?? '').split(',')));

  it('puts every service first when its full name is typed, in any case and without accents', () => {
    expect(services.length).toBeGreaterThan(150);
    const missed = services.filter(({ name, regions }) => {
      const plain = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const region = regions.includes('CA') ? 'CA' : 'US';
      return [name, plain.toUpperCase(), plain.toLowerCase()].some(
        (query) => searchCatalog(services, query, region)[0]?.name !== name,
      );
    });
    expect(missed.map((s) => s.name)).toEqual([]);
  });
});
