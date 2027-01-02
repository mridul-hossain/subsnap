// What the add screen writes to the local database, and what a late catalog refresh does to an open form.
import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { eq } from 'drizzle-orm';
import { getLocales } from 'expo-localization';
import { router } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';
import { AccessibilityInfo, Platform } from 'react-native';

import i18n from '@/i18n';
import { refreshCatalogAtLaunch, type CatalogRefresh } from '@/state/db/catalog';
import { getLocalDb, initLocalDb, type LocalDb } from '@/state/db/client';
import { catalogPlans, catalogServices, syncQueue } from '@/state/db/schema';
import { listSubscriptions } from '@/state/db/subscriptions';
import { openTestDb } from '@/state/db/__fixtures__/node-sqlite';

jest.mock('@/components/animated-icon', () => ({ AnimatedSplashOverlay: () => null }));
jest.mock('@expo/ui/community/datetime-picker', () => ({ DateTimePicker: jest.fn(() => null) }));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));
jest.mock('expo-localization', () => ({
  ...jest.requireActual('expo-localization'),
  getLocales: jest.fn(),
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
const fetchedAt = '2027-01-01T00:00:00.000Z';
let db: LocalDb;
let finishRefresh: (result: CatalogRefresh) => void;

const device = (regionCode: string, decimalSeparator: string) =>
  jest
    .mocked(getLocales)
    .mockReturnValue([{ languageTag: 'en-CA', regionCode, decimalSeparator }] as never);
const addService = (id: string, name: string) =>
  db
    .insert(catalogServices)
    .values({
      ...{ id, name, category: 'other', usageMeasurable: 'partial', fetchedAt },
      regions: ['CA', 'US'],
    })
    .run();
const addPlan = (
  id: string,
  name: string,
  amountCents: number,
  more: Partial<typeof catalogPlans.$inferInsert> = {},
) =>
  db
    .insert(catalogPlans)
    .values({
      ...{ id, name, amountCents, serviceId: 'flix', region: 'CA', currency: 'CAD' },
      ...{ cycle: 'monthly', tierRank: 1, lastVerifiedAt: '2027-01-01', fetchedAt },
      ...more,
    })
    .run();

beforeEach(() => {
  Platform.OS = 'android';
  db = initLocalDb(openTestDb());
  device('CA', ',');
  jest.mocked(refreshCatalogAtLaunch).mockReturnValue(new Promise((r) => (finishRefresh = r)));
  jest.mocked(getLocalDb).mockImplementation(() => db);
  addService('flix', 'Testflix');
  addService('gym', 'Test Gym');
});
afterEach(async () => {
  Platform.OS = os;
  jest.restoreAllMocks();
  await act(() => i18n.changeLanguage('en-CA'));
});

const open = () => renderRouter('src/app', { initialUrl: '/add' });
const refreshed = () => act(async () => finishRefresh({ status: 'refreshed', skipped: 0 }));
const type = (label: RegExp, text: string) =>
  fireEvent.changeText(screen.getByLabelText(label), text);
const choose = (name: string) => fireEvent.press(screen.getByRole('radio', { name }));
const suggest = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const pickService = async () => {
  await type(/^Service/, 'test');
  await suggest('Testflix');
};
const pickDate = async (name: RegExp, day: number) => {
  await fireEvent.press(screen.getByRole('button', { name }));
  const { onValueChange } = jest.mocked(DateTimePicker).mock.lastCall![0];
  await act(() => onValueChange?.({} as never, new Date(2099, 5, day, 12)));
};
const saveRow = async (label = 'Save') => {
  await fireEvent.press(screen.getByRole('button', { name: label }));
  await waitFor(() => expect(screen).toHavePathname('/subscriptions'));
  const rows = listSubscriptions(db);
  expect(rows).toHaveLength(1);
  return rows[0]!;
};
const price = () => screen.getByLabelText(/^Price/).props.value;

it('reads the plans of a picked service again after a late refresh, and saves the plan', async () => {
  await open();
  await pickService();
  expect(screen.queryByText('Plan')).toBeNull();
  addPlan('basic', 'Basic', 1205);
  addPlan('us', 'American', 999, { region: 'US', currency: 'USD' });
  await refreshed();
  expect(screen.queryByRole('radio', { name: /^American/ })).toBeNull();
  expect(screen.getByLabelText('Service')).toHaveProp('value', 'Testflix');
  await choose('Basic, Every month');
  expect(price()).toBe('12,05');
  await pickDate(/^Next renewal/, 10);
  expect(await saveRow()).toMatchObject({
    ...{ serviceId: 'flix', planId: 'basic', customName: null },
    ...{ amountCents: 1205, currency: 'CAD', cycle: 'monthly', cycleDays: null },
    ...{ nextRenewal: '2099-06-10', billingAnchor: '2099-06-10', isTrial: false, trialEnds: null },
  });
});

it('moves screen-reader focus to the Service input after a suggestion is chosen', async () => {
  const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockReturnValue();
  send.mockClear();
  await open();
  await pickService();
  await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  const [target, event] = send.mock.lastCall!;
  // Not toEqual: printing a host instance is slow.
  const { props } = target as unknown as { props: { accessibilityLabel?: string } };
  expect([props.accessibilityLabel, event]).toEqual(['Service', 'viewHoverEnter']);
});

it('a late refresh keeps the chosen plan and everything typed', async () => {
  addPlan('basic', 'Basic', 1205);
  await open();
  await pickService();
  await choose('Basic, Every month');
  await type(/^Price/, '10,5');
  await pickDate(/^Next renewal/, 10);
  addPlan('plus', 'Plus', 2000, { tierRank: 2 });
  await refreshed();
  expect(screen.getByRole('radio', { name: 'Plus, Every month' })).toBeTruthy();
  expect(await saveRow()).toMatchObject({ planId: 'basic', amountCents: 1050 });
});

const saveAfterDate = async () => {
  await pickDate(/^Next renewal/, 10);
  return saveRow();
};

it('a late refresh that removes the picked service keeps its name as a custom name', async () => {
  addPlan('basic', 'Basic', 1205);
  await open();
  await pickService();
  await choose('Basic, Every month');
  db.delete(catalogPlans).run();
  db.delete(catalogServices).where(eq(catalogServices.id, 'flix')).run();
  await refreshed();
  expect(screen.getByLabelText('Service')).toHaveProp('value', 'Testflix');
  expect(screen.queryByText('Plan')).toBeNull();
  expect(await saveAfterDate()).toMatchObject({
    ...{ serviceId: null, planId: null, customName: 'Testflix', amountCents: 1205 },
  });
});

it('a late refresh that removes the picked plan keeps its price until the cycle changes', async () => {
  addPlan('basic', 'Basic', 1205);
  addPlan('plus', 'Plus', 2000, { tierRank: 2 });
  await open();
  await pickService();
  await choose('Basic, Every month');
  db.delete(catalogPlans).where(eq(catalogPlans.id, 'basic')).run();
  await refreshed();
  expect(screen.getByRole('radio', { name: /^Not sure/, checked: true })).toBeTruthy();
  expect(price()).toBe('12,05');
  await choose('Every year');
  expect(price()).toBe('');
  expect(screen.getByText('Plan and price cleared. Enter the new price.')).toBeTruthy();
  await type(/^Price/, '99');
  expect(await saveAfterDate()).toMatchObject({
    ...{ serviceId: 'flix', planId: null, amountCents: 9900, cycle: 'yearly' },
  });
});

it('a typed price outlives a removed plan and a new cycle', async () => {
  addPlan('basic', 'Basic', 1205);
  await open();
  await pickService();
  await choose('Basic, Every month');
  await type(/^Price/, '10');
  db.delete(catalogPlans).run();
  await refreshed();
  await choose('Every year');
  expect(price()).toBe('10');
  expect(await saveAfterDate()).toMatchObject({
    serviceId: 'flix',
    planId: null,
    amountCents: 1000,
  });
});

it.each([
  ['US dollar (USD)', { currency: 'USD', cycle: 'monthly' }],
  ['Every year', { currency: 'CAD', cycle: 'yearly' }],
])('%s, then a refresh removes the service just before Save', async (to, expected) => {
  addPlan('basic', 'Basic', 1205);
  await open();
  await pickService();
  await choose('Basic, Every month');
  await choose(to);
  await type(/^Price/, '8');
  await pickDate(/^Next renewal/, 10);
  db.delete(catalogServices).where(eq(catalogServices.id, 'flix')).run(); // its plans go too
  await refreshed();
  expect(await saveRow()).toMatchObject({
    ...{ serviceId: null, planId: null, customName: 'Testflix', amountCents: 800 },
    ...expected,
  });
});

it('a refresh that removes only the plan just before Save keeps the service and the price', async () => {
  addPlan('basic', 'Basic', 1205);
  await open();
  await pickService();
  await choose('Basic, Every month');
  await pickDate(/^Next renewal/, 10);
  db.update(catalogPlans).set({ active: false }).run();
  await refreshed();
  expect(await saveRow()).toMatchObject({
    ...{ serviceId: 'flix', planId: null, customName: null },
    ...{ amountCents: 1205, currency: 'CAD', cycle: 'monthly' },
  });
});

it.each([{ cycle: 'yearly' }, { currency: 'USD' }] as const)(
  'a refresh that changes the picked plan to %j drops the plan, not what the form shows',
  async (changed) => {
    addPlan('basic', 'Basic', 1205);
    await open();
    await pickService();
    await choose('Basic, Every month');
    await pickDate(/^Next renewal/, 10);
    db.update(catalogPlans).set(changed).run();
    await refreshed();
    expect(screen.getByRole('radio', { name: /^Not sure/, checked: true })).toBeTruthy();
    // Still true: it says what the fields show.
    expect(screen.getByText('Price set to $12.05, every month.')).toBeTruthy();
    expect(await saveRow()).toMatchObject({
      ...{ serviceId: 'flix', planId: null, amountCents: 1205, currency: 'CAD', cycle: 'monthly' },
    });
  },
);

it('a refresh that only changes the price keeps the plan', async () => {
  addPlan('basic', 'Basic', 1205);
  await open();
  await pickService();
  await choose('Basic, Every month');
  await pickDate(/^Next renewal/, 10);
  db.update(catalogPlans).set({ amountCents: 1500 }).run();
  await refreshed();
  expect(await saveRow()).toMatchObject({ planId: 'basic', amountCents: 1205 });
});

it.each([
  ['the announcement', AccessibilityInfo, 'announceForAccessibility'],
  ['leaving the screen', router, 'dismissTo'],
])('a failure of %s after the insert is not a failed save', async (_, target, method) => {
  await open();
  const step = jest.spyOn(target as typeof router, method as 'dismissTo');
  step.mockImplementationOnce(() => {
    throw new Error('native module');
  });
  await type(/^Service/, 'Gym');
  await type(/^Price/, '5');
  await pickDate(/^Next renewal/, 10);
  const { onClick } = screen.getByRole('button', { name: 'Save' }).props;
  await act(async () => onClick({}));
  await waitFor(() => expect(step).toHaveBeenCalled());
  expect(screen.queryByRole('alert')).toBeNull();
  await act(async () => onClick({})); // a retry adds nothing
  expect(listSubscriptions(db)).toHaveLength(1);
  expect(screen).toHavePathname(method === 'dismissTo' ? '/add' : '/subscriptions');
});

it('a refresh that ends after the screen closed reads nothing', async () => {
  await renderRouter('src/app', { initialUrl: '/subscriptions' });
  await fireEvent.press(screen.getByRole('button', { name: 'Add subscription' }));
  await act(() => router.back());
  await waitFor(() => expect(screen.queryByLabelText('Service')).toBeNull());
  jest.mocked(getLocalDb).mockClear();
  await refreshed();
  expect(getLocalDb).not.toHaveBeenCalled();
});

it.each([
  ['Every week', { cycle: 'weekly', currency: 'CAD' }],
  ['US dollar (USD)', { cycle: 'monthly', currency: 'USD' }],
])('%s after a plan: no plan is saved, the typed price is', async (to, expected) => {
  addPlan('basic', 'Basic', 1205);
  await open();
  await pickService();
  await choose('Basic, Every month');
  await choose(to);
  expect(price()).toBe('');
  await type(/^Price/, '8');
  await pickDate(/^Next renewal/, 10);
  expect(await saveRow()).toMatchObject({
    ...{ serviceId: 'flix', planId: null, amountCents: 800 },
    ...expected,
  });
});

it('editing a picked name saves a custom name without the service or its plan', async () => {
  addPlan('basic', 'Basic', 1205);
  await open();
  await pickService();
  await choose('Basic, Every month');
  await type(/^Service/, 'Testflix family');
  expect(screen.queryByText('Plan')).toBeNull();
  expect(price()).toBe('');
  await type(/^Price/, '0,99');
  await pickDate(/^Next renewal/, 10);
  expect(await saveRow()).toMatchObject({
    ...{ serviceId: null, planId: null, customName: 'Testflix family', amountCents: 99 },
  });
});

it('"Keep the name I typed" saves the trimmed name; a double tap on Save writes one row', async () => {
  await open();
  await type(/^Service/, ' Test ');
  await suggest('Keep the name I typed');
  await type(/^Price/, '5');
  await pickDate(/^Next renewal/, 10);
  const { onClick } = screen.getByRole('button', { name: 'Save' }).props;
  await act(async () => [onClick({}), onClick({})]);
  await waitFor(() => expect(screen).toHavePathname('/subscriptions'));
  const rows = listSubscriptions(db);
  expect(rows).toMatchObject([{ customName: 'Test', serviceId: null }]);
  expect(db.select().from(syncQueue).all()).toMatchObject([{ rowId: rows[0]!.id, op: 'upsert' }]);
});

it('in French: saves a comma price, a custom cycle and a trial, and announces it', async () => {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  announce.mockClear();
  await open();
  await act(() => i18n.changeLanguage('fr-CA'));
  await type(/^Service/, 'Café');
  await type(/^Prix/, '1 299,05');
  await choose('Personnalisée');
  await type(/^Jours entre/, '45');
  await pickDate(/^Prochain renouvellement/, 10);
  await fireEvent.press(screen.getByRole('switch', { name: 'Essai gratuit' }));
  await pickDate(/^Fin de l’essai/, 10); // the renewal day itself is allowed
  expect(await saveRow('Enregistrer')).toMatchObject({
    ...{ customName: 'Café', amountCents: 129905, currency: 'CAD', cycle: 'custom', cycleDays: 45 },
    ...{ nextRenewal: '2099-06-10', billingAnchor: '2099-06-10' },
    ...{ isTrial: true, trialEnds: '2099-06-10', source: 'manual', ownerId: null },
  });
  expect(announce.mock.calls).toEqual([['Abonnement ajouté.']]);
});

it('does not save the day count or trial end of choices that were undone', async () => {
  await open();
  await type(/^Service/, 'Gym');
  await type(/^Price/, '5');
  await choose('Custom');
  await type(/^Days between/, '45');
  await choose('Every 3 months');
  await pickDate(/^Next renewal/, 10);
  const trial = () => fireEvent.press(screen.getByRole('switch', { name: 'Free trial' }));
  await trial();
  await pickDate(/^Trial ends/, 5);
  await trial();
  expect(await saveRow()).toMatchObject({
    ...{ cycle: 'quarterly', cycleDays: null, isTrial: false, trialEnds: null },
  });
});
