import { render, screen } from '@testing-library/react-native';

import HomeScreen from '@/app/index';
import SavingsScreen from '@/app/savings';
import SettingsScreen from '@/app/settings';
import SubscriptionsScreen from '@/app/subscriptions';
import i18n, { initI18n } from '@/i18n';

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
