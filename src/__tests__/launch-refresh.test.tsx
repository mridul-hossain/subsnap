import { openDatabaseSync } from 'expo-sqlite';
import { act, renderRouter, screen, testRouter } from 'expo-router/testing-library';

import i18n from '@/i18n';
import { refreshCatalogAtLaunch } from '@/state/db/catalog';

jest.mock('@/components/animated-icon', () => ({ AnimatedSplashOverlay: () => null }));
jest.mock('expo-sqlite', () => ({
  openDatabaseSync: jest.fn(() => {
    throw new Error('cannot open');
  }),
}));
// The real refresh, wrapped so its calls can be counted and its result replaced.
jest.mock('@/state/db/catalog', () => {
  const actual = jest.requireActual('@/state/db/catalog');
  return { ...actual, refreshCatalogAtLaunch: jest.fn(actual.refreshCatalogAtLaunch) };
});
const refresh = jest.mocked(refreshCatalogAtLaunch);

beforeEach(() => refresh.mockClear());
afterEach(() => act(() => i18n.changeLanguage('en-CA')));

it.each([
  ['/', '(tabs)', 'Home', 'Accueil'],
  ['/subscriptions', 'subscriptions', 'Subscriptions', 'Abonnements'],
  ['/savings', 'savings', 'Savings', 'Économies'],
  ['/settings', 'settings', 'Settings', 'Paramètres'],
])('%s keeps its URL inside the tabs group, in EN and FR', async (url, segment, en, fr) => {
  const app = await renderRouter('src/app', { initialUrl: url });
  expect(app.getPathname()).toBe(url);
  expect(app.getSegments()[0]).toBe('(tabs)');
  expect(app.getSegments().at(-1)).toBe(segment);
  expect(await screen.findByRole('header', { name: en })).toBeTruthy();
  await act(() => i18n.changeLanguage('fr-CA'));
  expect(await screen.findByRole('header', { name: fr })).toBeTruthy();
});

it('shows the app while the refresh is still running, and asks once across tab changes', async () => {
  refresh.mockReturnValueOnce(new Promise(() => {}));
  await renderRouter('src/app', { initialUrl: '/' });
  expect(await screen.findByRole('header', { name: 'Home' })).toBeTruthy();
  await testRouter.navigate('/settings');
  expect(await screen.findByRole('header', { name: 'Settings' })).toBeTruthy();
  await testRouter.navigate('/');
  expect(refresh).toHaveBeenCalledTimes(1);
});

it('a second mount in the same launch does not try again after a failure', async () => {
  jest.mocked(openDatabaseSync).mockClear();
  const first = await renderRouter('src/app', { initialUrl: '/' });
  await first.unmount();
  await renderRouter('src/app', { initialUrl: '/savings' });
  expect(await screen.findByRole('header', { name: 'Savings' })).toBeTruthy();
  expect(refresh).toHaveBeenCalledTimes(2);
  await expect(refresh.mock.results[1]!.value).resolves.toEqual({ status: 'failed', skipped: 0 });
  // None if an earlier test in this file already made the launch's only attempt.
  expect(jest.mocked(openDatabaseSync).mock.calls.length).toBeLessThanOrEqual(1);
});
