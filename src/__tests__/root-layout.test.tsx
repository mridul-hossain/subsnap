import { openDatabaseSync } from 'expo-sqlite';
import { renderRouter, screen } from 'expo-router/testing-library';

// Splash art only; expo-router's test helper replaces Reanimated, which it needs.
jest.mock('@/components/animated-icon', () => ({ AnimatedSplashOverlay: () => null }));
// A database that cannot open must not take the shell down.
jest.mock('expo-sqlite', () => ({
  openDatabaseSync: jest.fn(() => {
    throw new Error('cannot open');
  }),
}));

it.each([
  ['/', 'Home'],
  ['/savings', 'Savings'],
])('%s opens its tab; the database is opened once per launch', async (initialUrl, title) => {
  await renderRouter('src/app', { initialUrl });
  expect(await screen.findByRole('header', { name: title })).toBeTruthy();
  expect(openDatabaseSync).toHaveBeenCalledTimes(1);
});
