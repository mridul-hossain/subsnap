import { getLocales } from 'expo-localization';
import { Storage } from 'expo-sqlite/kv-store';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import enCA from './locales/en-CA.json';
import enUS from './locales/en-US.json';
import frCA from './locales/fr-CA.json';

export const SUPPORTED_LOCALES = ['en-CA', 'en-US', 'fr-CA'] as const;
export type AppLocale = (typeof SUPPORTED_LOCALES)[number];

export const resources = {
  'en-CA': { translation: enCA },
  'en-US': { translation: enUS },
  'fr-CA': { translation: frCA },
} as const;

/** First device locale we can serve: any French -> fr-CA, en-US -> en-US, other English -> en-CA. */
export const resolveLocale = (tags: readonly string[]): AppLocale => {
  for (const tag of tags) {
    const lower = tag.toLowerCase();
    if (lower.startsWith('fr')) return 'fr-CA';
    if (lower === 'en-us') return 'en-US';
    if (lower.startsWith('en')) return 'en-CA';
  }
  return 'en-CA';
};

/** The user's saved language if we still support it, otherwise the best match for the device languages. */
export const pickLocale = (saved: string | null, deviceTags: readonly string[]): AppLocale =>
  SUPPORTED_LOCALES.find((l) => l === saved) ?? resolveLocale(deviceTags);

/** What the user picked in Settings: a supported locale, or 'system' to follow the device. */
export type LanguageChoice = AppLocale | 'system';

const LANGUAGE_KEY = 'language';
const deviceTags = () => getLocales().map((l) => l.languageTag);
const savedLanguage = () => Storage.getItemSync(LANGUAGE_KEY);

export const getLanguageChoice = (): LanguageChoice =>
  SUPPORTED_LOCALES.find((l) => l === savedLanguage()) ?? 'system';

/** Saves the choice on the device (synchronous SQLite, so the next start reads it before first render). */
export const setLanguage = (choice: LanguageChoice) => {
  if (choice === 'system') Storage.removeItemSync(LANGUAGE_KEY);
  else Storage.setItemSync(LANGUAGE_KEY, choice);
  // eslint-disable-next-line import/no-named-as-default-member -- same default-instance API as initI18n
  return i18n.changeLanguage(pickLocale(savedLanguage(), deviceTags()));
};

export const initI18n = (override?: AppLocale) =>
  // eslint-disable-next-line import/no-named-as-default-member -- i18next documents the default-instance API
  i18n.use(initReactI18next).init({
    resources,
    lng: override ?? pickLocale(savedLanguage(), deviceTags()),
    fallbackLng: 'en-CA',
    interpolation: { escapeValue: false },
  });

export default i18n;
