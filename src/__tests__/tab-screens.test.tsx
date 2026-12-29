import { fireEvent, render, screen } from '@testing-library/react-native';

import HomeScreen from '@/app/(tabs)/index';
import SavingsScreen from '@/app/(tabs)/savings';
import SettingsScreen from '@/app/(tabs)/settings';
import SubscriptionsScreen from '@/app/(tabs)/subscriptions';
import i18n, { getLanguageChoice, initI18n, setLanguage } from '@/i18n';

jest.mock('expo-constants', () => ({ expoConfig: { version: '1.2.3' } }));

const SCREENS = [
  ['home', HomeScreen],
  ['subscriptions', SubscriptionsScreen],
  ['savings', SavingsScreen],
  ['settings', SettingsScreen],
] as const;

describe.each(['en-CA', 'fr-CA'] as const)('%s', (locale) => {
  beforeAll(async () => {
    await initI18n(locale);
    await i18n.changeLanguage(locale);
  });

  it.each(SCREENS)('%s shows its localized title as a header', async (key, Screen) => {
    await render(<Screen />);
    expect(screen.getByRole('header', { name: i18n.t(`tabs.${key}`) })).toBeTruthy();
  });
});

it('settings shows the app version', async () => {
  await i18n.changeLanguage('en-CA');
  await render(<SettingsScreen />);
  expect(screen.getByText('SubSnap version 1.2.3')).toBeTruthy();
});

it('settings says the user is in local-only mode', async () => {
  await i18n.changeLanguage('en-CA');
  await render(<SettingsScreen />);
  expect(screen.getByRole('header', { name: 'Account' })).toBeTruthy();
  expect(screen.getByText('Not signed in. Your subscriptions stay on this phone.')).toBeTruthy();
});

it('settings language picker switches the language and saves it', async () => {
  await setLanguage('en-CA');
  await render(<SettingsScreen />);
  expect(screen.getByRole('radio', { name: 'English (Canada)', checked: true })).toBeTruthy();

  await fireEvent.press(screen.getByRole('radio', { name: 'Français (Canada)' }));

  expect(await screen.findByRole('header', { name: 'Paramètres' })).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'Français (Canada)', checked: true })).toBeTruthy();
  expect(getLanguageChoice()).toBe('fr-CA');

  await fireEvent.press(screen.getByRole('radio', { name: 'Langue de l’appareil' }));
  expect(getLanguageChoice()).toBe('system');
});
