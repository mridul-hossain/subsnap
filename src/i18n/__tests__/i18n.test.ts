import { pickLocale, resolveLocale, resources } from '..';

const keysOf = (obj: object, prefix = ''): string[] =>
  Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === 'object' ? keysOf(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  );

describe('translations', () => {
  const base = keysOf(resources['en-CA'].translation).sort();

  it.each(['en-US', 'fr-CA'] as const)('%s has exactly the en-CA keys', (locale) => {
    expect(keysOf(resources[locale].translation).sort()).toEqual(base);
  });
});

describe('resolveLocale', () => {
  it.each([
    [['fr-CA'], 'fr-CA'],
    [['fr-FR'], 'fr-CA'],
    [['en-US'], 'en-US'],
    [['en-GB'], 'en-CA'],
    [['de-DE', 'fr-CA'], 'fr-CA'],
    [[], 'en-CA'],
  ])('%j -> %s', (tags, expected) => {
    expect(resolveLocale(tags)).toBe(expected);
  });
});

describe('pickLocale', () => {
  it('uses a saved choice when it is supported', () => {
    expect(pickLocale('fr-CA', ['en-US'])).toBe('fr-CA');
  });
  it('falls back to the device language when nothing valid is saved', () => {
    expect(pickLocale(null, ['en-US'])).toBe('en-US');
    expect(pickLocale('de-DE', ['fr-FR'])).toBe('fr-CA');
  });
});
