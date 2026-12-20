import { getLocales } from 'expo-localization';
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

export const initI18n = (override?: AppLocale) =>
  // eslint-disable-next-line import/no-named-as-default-member -- i18next documents the default-instance API
  i18n.use(initReactI18next).init({
    resources,
    lng: override ?? resolveLocale(getLocales().map((l) => l.languageTag)),
    fallbackLng: 'en-CA',
    interpolation: { escapeValue: false },
  });

export default i18n;
