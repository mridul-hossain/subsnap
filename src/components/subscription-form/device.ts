import { getLocales } from 'expo-localization';

import { localDate, type PlainDate } from '@/domain/billing';

// The device's region and number format, not the app's language: an English app in Montréal still pays in CAD.

/** Region for catalog search and plans; Canada when the device is set to neither. */
export const deviceRegion = (): 'CA' | 'US' => (getLocales()[0]?.regionCode === 'US' ? 'US' : 'CA');

/** The decimal mark the device's number pad types. */
export const deviceDecimalMark = (): '.' | ',' =>
  getLocales()[0]?.decimalSeparator === ',' ? ',' : '.';

/** Today in the device's time zone. Call it when needed: a form can stay open past midnight. */
export const deviceToday = (now = new Date()): PlainDate =>
  localDate(now, Intl.DateTimeFormat().resolvedOptions().timeZone);
