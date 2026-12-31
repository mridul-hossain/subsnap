import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';
import { Platform } from 'react-native';

import { useSubscriptionAdded } from '@/hooks/use-subscription-added';
import i18n from '@/i18n';
import { refreshCatalogAtLaunch, type CatalogRefresh } from '@/state/db/catalog';
import { getLocalDb, initLocalDb, type LocalDb } from '@/state/db/client';
import { catalogServices } from '@/state/db/schema';
import { listSubscriptions } from '@/state/db/subscriptions';
import { openTestDb } from '@/state/db/__fixtures__/node-sqlite';

jest.mock('@/components/animated-icon', () => ({ AnimatedSplashOverlay: () => null }));
jest.mock('@expo/ui/community/datetime-picker', () => ({ DateTimePicker: jest.fn(() => null) }));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));
jest.mock('@/state/db/client', () => ({
  ...jest.requireActual('@/state/db/client'),
  getLocalDb: jest.fn(),
}));
jest.mock('@/state/db/catalog', () => ({
  ...jest.requireActual('@/state/db/catalog'),
  refreshCatalogAtLaunch: jest.fn(),
}));

const os = Platform.OS;
let db: LocalDb;
beforeEach(() => {
  useSubscriptionAdded.setState(false);
  Platform.OS = 'android';
  db = initLocalDb(openTestDb());
  jest.mocked(refreshCatalogAtLaunch).mockResolvedValue({ status: 'failed', skipped: 0 });
  jest
    .mocked(getLocalDb)
    .mockReset()
    .mockImplementation(() => db);
});
afterEach(async () => {
  Platform.OS = os;
  await act(() => i18n.changeLanguage('en-CA'));
});

const press = (role: 'button' | 'radio', name: string | RegExp) =>
  fireEvent.press(screen.getByRole(role, { name }));
const fillPriceAndDate = async () => {
  await fireEvent.changeText(screen.getByLabelText(/^Price, /), '12.50');
  await press('button', /^Next renewal/);
  const { onValueChange } = jest.mocked(DateTimePicker).mock.lastCall![0];
  await act(() => onValueChange?.({} as never, new Date(2099, 5, 10, 12)));
};
const addService = () =>
  db
    .insert(catalogServices)
    .values({
      id: 'flix',
      name: 'Testflix',
      category: 'other',
      usageMeasurable: 'partial',
      regions: ['CA', 'US'],
      fetchedAt: new Date().toISOString(),
    })
    .run();

it('opens from the Subscriptions tab, saves a catalog service and returns there', async () => {
  addService();
  await renderRouter('src/app', { initialUrl: '/subscriptions' });
  expect(screen.getByText('No subscriptions yet.')).toBeTruthy();
  await press('button', 'Add subscription');
  expect(screen).toHavePathname('/add');
  expect(router.canDismiss()).toBe(true);
  await fireEvent.changeText(screen.getByLabelText('Service'), 'test');
  await press('button', 'Testflix');
  await fillPriceAndDate();
  await press('button', 'Save');
  await waitFor(() => expect(screen).toHavePathname('/subscriptions'));
  expect(router.canDismiss()).toBe(false); // nothing left above the tabs
  // Visible, and spoken by the add screen's announcement only.
  const added = screen.getByText('Subscription added.');
  expect(added.parent!.props.accessibilityLiveRegion).toBeUndefined();
  expect(screen.queryByText('No subscriptions yet.')).toBeNull();
  expect(listSubscriptions(db)).toMatchObject([
    {
      serviceId: 'flix',
      planId: null,
      customName: null,
      amountCents: 1250,
      currency: 'USD', // the mocked device is in the US
      cycle: 'monthly',
      nextRenewal: '2099-06-10',
      billingAnchor: '2099-06-10',
    },
  ]);
});

it('a link cannot show that a subscription was added', async () => {
  await renderRouter('src/app', { initialUrl: '/subscriptions?added=true' });
  expect(screen.getByText('No subscriptions yet.')).toBeTruthy();
  expect(screen.queryByText('Subscription added.')).toBeNull();
});

it('a double tap opens one form', async () => {
  await renderRouter('src/app', { initialUrl: '/subscriptions' });
  const { onClick } = screen.getByRole('button', { name: 'Add subscription' }).props;
  await act(() => {
    onClick({});
    onClick({});
  });
  expect(screen).toHavePathname('/add');
  await act(() => router.back());
  expect(screen).toHavePathname('/subscriptions');
});

it('opened by a link with no catalog, saves a custom name and goes to Subscriptions', async () => {
  jest.mocked(getLocalDb).mockImplementation(() => {
    throw new Error('cannot open');
  });
  await renderRouter('src/app', { initialUrl: '/add' });
  await fireEvent.changeText(screen.getByLabelText('Service'), 'My gym');
  await fillPriceAndDate();
  await press('button', 'Save');
  // The database is still closed: nothing is lost, and the next try works.
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(screen).toHavePathname('/add');
  jest.mocked(getLocalDb).mockImplementation(() => db);
  await press('button', 'Save');
  await waitFor(() => expect(screen).toHavePathname('/subscriptions'));
  expect(router.canDismiss()).toBe(false);
  expect(listSubscriptions(db)).toMatchObject([{ customName: 'My gym', serviceId: null }]);
});

it('suggests services once the first catalog refresh ends, keeping the typed text', async () => {
  let finish!: (result: CatalogRefresh) => void;
  jest.mocked(refreshCatalogAtLaunch).mockReturnValue(new Promise((done) => (finish = done)));
  await renderRouter('src/app', { initialUrl: '/add' });
  await fireEvent.changeText(screen.getByLabelText('Service'), 'test');
  expect(screen.queryByRole('button', { name: 'Testflix' })).toBeNull();
  addService();
  await act(async () => finish({ status: 'refreshed', skipped: 0 }));
  expect(screen.getByLabelText('Service')).toHaveProp('value', 'test');
  await press('button', 'Testflix');
  expect(screen.getByLabelText('Service')).toHaveProp('value', 'Testflix');
});

it('has a French title, and a Close button on iOS', async () => {
  Platform.OS = 'ios';
  await renderRouter('src/app', { initialUrl: '/add' });
  expect(JSON.stringify(screen.toJSON())).toContain('"Close"');
  await act(() => i18n.changeLanguage('fr-CA'));
  const tree = JSON.stringify(screen.toJSON());
  expect(tree).toContain('Ajouter un abonnement');
  expect(tree).toContain('"Fermer"');
});
