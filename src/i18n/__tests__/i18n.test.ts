import { getLocales } from 'expo-localization';
import { Storage } from 'expo-sqlite/kv-store';

import i18n, {
  getLanguageChoice,
  initI18n,
  pickLocale,
  resolveLocale,
  resources,
  setLanguage,
} from '..';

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

it('French form texts keep numbers and colons on one line with a non-breaking space', () => {
  const texts = JSON.stringify(resources['fr-CA'].translation.subscriptionForm);
  expect(texts).not.toMatch(/\d (\d|mois)|\{\{count\}\} | \{\{maxDays\}\}| : /);
  expect(texts.match(/\u00a0/g)?.length).toBeGreaterThanOrEqual(8);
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

describe('language preference', () => {
  const deviceLocale = () => resolveLocale(getLocales().map((l) => l.languageTag));

  beforeEach(() => Storage.removeItemSync('language'));

  it('defaults to the system language when nothing is saved', async () => {
    expect(getLanguageChoice()).toBe('system');
    await initI18n();
    expect(i18n.language).toBe(deviceLocale());
  });

  it('saves a chosen language, switches to it and uses it on the next start', async () => {
    await initI18n();
    await setLanguage('fr-CA');
    expect(i18n.language).toBe('fr-CA');
    expect(getLanguageChoice()).toBe('fr-CA');
    await initI18n();
    expect(i18n.language).toBe('fr-CA');
  });

  it('forgets the saved language when the user picks the system default', async () => {
    await setLanguage('en-US');
    await setLanguage('system');
    expect(getLanguageChoice()).toBe('system');
    expect(i18n.language).toBe(deviceLocale());
  });

  it('ignores a saved value it no longer supports', () => {
    Storage.setItemSync('language', 'de-DE');
    expect(getLanguageChoice()).toBe('system');
  });
});
