// The edit route on a real local database: what it opens, what it writes and what it refuses.
import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { getLocales } from 'expo-localization';
import { router } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';
import { AccessibilityInfo, Platform } from 'react-native';

import { useSubscriptionSaved } from '@/hooks/use-subscription-saved';
import i18n from '@/i18n';
import { refreshCatalogAtLaunch } from '@/state/db/catalog';
import { getLocalDb, initLocalDb, type LocalDb } from '@/state/db/client';
import { catalogPlans, catalogServices, syncQueue } from '@/state/db/schema';
import {
  createSubscription,
  getSubscription,
  softDeleteSubscription,
  type SubscriptionInput,
} from '@/state/db/subscriptions';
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
const CREATED = new Date('2026-01-31T12:00:00.000Z');
// Billed on the 31st, with a renewal that is already past.
const input: SubscriptionInput = {
  ...{ customName: 'Gym', amountCents: 2599, currency: 'CAD', cycle: 'monthly' },
  ...{ billingAnchor: '2026-01-31', nextRenewal: '2026-02-28' },
  ...{ essential: true, usageStatus: 'rarely', reminderDays: [1, 7], source: 'ocr' },
};
let db: LocalDb;

beforeEach(() => {
  Platform.OS = 'android';
  useSubscriptionSaved.setState(null);
  db = initLocalDb(openTestDb());
  jest
    .mocked(getLocales)
    .mockReturnValue([{ languageTag: 'en-CA', regionCode: 'CA', decimalSeparator: ',' }] as never);
  jest.mocked(refreshCatalogAtLaunch).mockResolvedValue({ status: 'failed', skipped: 0 });
  jest.mocked(getLocalDb).mockImplementation(() => db);
});
afterEach(async () => {
  Platform.OS = os;
  jest.restoreAllMocks();
  await act(() => i18n.changeLanguage('en-CA'));
});

const create = (more: Partial<SubscriptionInput> = {}) =>
  createSubscription(db, { ...input, ...more }, CREATED);
const open = (path: string) => renderRouter('src/app', { initialUrl: `/edit/${path}` });
const field = (label: RegExp) => screen.getByLabelText(label);
const save = (name = 'Save') => fireEvent.press(screen.getByRole('button', { name }));
const closed = () => waitFor(() => expect(screen).toHavePathname('/subscriptions'));
const queued = () => db.select().from(syncQueue).all().length;
/** Testflix with a Canadian and an American plan, both dearer than the stored rows. */
const addFlix = () => {
  const fetchedAt = CREATED.toISOString();
  const service = { category: 'other', usageMeasurable: 'partial' } as const;
  db.insert(catalogServices)
    .values({ ...service, id: 'flix', name: 'Testflix', regions: ['CA', 'US'], fetchedAt })
    .run();
  const plan = { serviceId: 'flix', cycle: 'monthly', tierRank: 1, fetchedAt } as const;
  const price = { amountCents: 1500, lastVerifiedAt: '2026-01-01' };
  db.insert(catalogPlans)
    .values([
      { ...plan, ...price, id: 'ca', name: 'Basic', region: 'CA', currency: 'CAD' },
      { ...plan, ...price, id: 'us', name: 'American', region: 'US', currency: 'USD' },
    ])
    .run();
};
const flix = { serviceId: 'flix', planId: 'ca', customName: null, amountCents: 1000 };
const NOT_FOUND = 'We couldn’t find this subscription. It may have been deleted.';

it('opens filled in; an unchanged save keeps every column, says so and goes back', async () => {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  announce.mockClear();
  const row = create();
  await open(row.id);
  expect(field(/^Service/)).toHaveProp('value', 'Gym');
  expect(field(/^Price/)).toHaveProp('value', '25,99');
  expect(screen.getByRole('button', { name: 'Next renewal, February 28, 2026' })).toBeTruthy();
  await save();
  await closed();
  expect(router.canDismiss()).toBe(false);
  expect(screen.getByText('Changes saved.')).toBeTruthy();
  expect(announce.mock.calls).toEqual([['Changes saved.']]);
  expect(getSubscription(db, row.id)).toEqual({ ...row, updatedAt: expect.any(String) });
});

it('saves changes once for a double tap', async () => {
  const row = create();
  await open(row.id);
  await fireEvent.changeText(field(/^Price/), '30,5');
  await fireEvent.press(screen.getByRole('button', { name: /^Next renewal/ }));
  const { onValueChange } = jest.mocked(DateTimePicker).mock.lastCall![0];
  await act(() => onValueChange?.({} as never, new Date(2099, 5, 10, 12)));
  const before = queued();
  const { onClick } = screen.getByRole('button', { name: 'Save' }).props;
  await act(async () => [onClick({}), onClick({})]);
  await closed();
  expect(queued()).toBe(before + 1);
  expect(getSubscription(db, row.id)).toEqual({
    ...{ ...row, amountCents: 3050, nextRenewal: '2099-06-10', billingAnchor: '2099-06-10' },
    updatedAt: expect.any(String),
  });
});

it('keeps a stored service and plan without a catalog, and never saves the fallback', async () => {
  const row = create({ serviceId: 'gone', planId: 'retired', customName: null });
  await open(row.id);
  expect(screen.getByPlaceholderText('Name unavailable')).toBeTruthy();
  await fireEvent.changeText(field(/^Price/), '9');
  await save();
  await closed();
  expect(getSubscription(db, row.id)).toEqual({
    ...{ ...row, amountCents: 900 },
    updatedAt: expect.any(String),
  });
});

it('keeps the stored amount and a plan of another region', async () => {
  addFlix();
  const rows = [
    create(flix),
    create({ ...flix, planId: 'us', currency: 'USD' }),
    create({ ...flix, customName: 'Family TV' }), // a name of its own next to the service
  ];
  for (const row of rows) {
    await open(row.id);
    expect(field(/^Service/)).toHaveProp('value', 'Testflix');
    expect(field(/^Price/)).toHaveProp('value', '10,00');
    await save();
    await closed();
    expect(getSubscription(db, row.id)).toEqual({ ...row, updatedAt: expect.any(String) });
    await screen.unmount();
  }
});

describe('a catalog refresh while the form is open', () => {
  const noPlan = { planId: null };
  const noService = { serviceId: null, planId: null, customName: 'Testflix' };
  const removeService = () => db.delete(catalogServices).run(); // its plans go too
  const removePlan = () => db.delete(catalogPlans).run();
  const toUsd = () => db.update(catalogPlans).set({ currency: 'USD' }).run();
  const toYearly = () => db.update(catalogPlans).set({ cycle: 'yearly' }).run();

  it.each<[string, boolean, () => unknown, string, Partial<SubscriptionInput>]>([
    ['never lists the ids: they stay', false, () => {}, '', {}],
    ['lists them only now: the stored amount stays', false, addFlix, 'Testflix', {}],
    ['removes the service: its name stays', true, removeService, 'Testflix', noService],
    ['removes the plan', true, removePlan, 'Testflix', noPlan],
    ['gives the plan another currency', true, toUsd, 'Testflix', noPlan],
    ['gives the plan another cycle', true, toYearly, 'Testflix', noPlan],
  ])('%s', async (_, listed, change, name, expected) => {
    let finish!: () => void;
    jest
      .mocked(refreshCatalogAtLaunch)
      .mockReturnValue(new Promise((r) => (finish = () => r({ status: 'refreshed', skipped: 0 }))));
    if (listed) addFlix();
    const row = create(flix);
    await open(row.id);
    expect(field(/^Service/)).toHaveProp('value', listed ? 'Testflix' : '');
    change();
    await act(async () => finish());
    expect(field(/^Service/)).toHaveProp('value', name);
    expect(field(/^Price/)).toHaveProp('value', '10,00');
    await save();
    await closed();
    expect(getSubscription(db, row.id)).toEqual({
      ...{ ...row, ...expected },
      updatedAt: expect.any(String),
    });
  });
});

it.each([
  ['services', ['listCatalogServices']],
  ['plans', ['listServicePlans']],
  ['services and plans', ['listCatalogServices', 'listServicePlans']],
] as const)('a failed second read of the %s removes nothing', async (_, reads) => {
  let finish!: () => void;
  jest
    .mocked(refreshCatalogAtLaunch)
    .mockReturnValue(new Promise((r) => (finish = () => r({ status: 'refreshed', skipped: 0 }))));
  addFlix();
  const row = create(flix);
  await open(row.id);
  const catalog = jest.requireMock<typeof import('@/state/db/catalog')>('@/state/db/catalog');
  const failed = reads.map((read) =>
    jest.spyOn(catalog, read).mockImplementation(() => {
      throw new Error('cannot read');
    }),
  );
  await act(async () => finish());
  failed.forEach((read) => expect(read).toHaveBeenCalled());
  expect(field(/^Service/)).toHaveProp('value', 'Testflix');
  expect(screen.getByRole('radio', { name: 'Basic, Every month', checked: true })).toBeTruthy();
  await save();
  await closed();
  expect(getSubscription(db, row.id)).toEqual({ ...row, updatedAt: expect.any(String) });
});

it('a row deleted while the form was open is a failed save, and stays deleted', async () => {
  const row = create();
  await open(row.id);
  softDeleteSubscription(db, row.id);
  const before = queued();
  await save();
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Your subscription wasn’t saved. Try again.',
  );
  expect(screen).toHavePathname(`/edit/${row.id}`);
  expect(useSubscriptionSaved.getState()).toBeNull();
  expect([getSubscription(db, row.id), queued()]).toEqual([undefined, before]);
});

it.each([
  ['the announcement', AccessibilityInfo, 'announceForAccessibility'],
  ['leaving the screen', router, 'dismissTo'],
])('a failure of %s after the update is not a failed save', async (_, target, method) => {
  const row = create();
  await open(row.id);
  const step = jest.spyOn(target as typeof router, method as 'dismissTo');
  step.mockImplementationOnce(() => {
    throw new Error('native module');
  });
  const before = queued();
  const { onClick } = screen.getByRole('button', { name: 'Save' }).props;
  await act(async () => onClick({}));
  await waitFor(() => expect(step).toHaveBeenCalled());
  expect(screen.queryByRole('alert')).toBeNull();
  await act(async () => onClick({})); // a retry writes nothing
  expect(queued()).toBe(before + 1);
  expect(getSubscription(db, row.id)!.updatedAt).not.toBe(row.updatedAt);
});

it.each([
  ['an unknown id', () => '00000000-0000-4000-8000-000000000000'],
  ['a malformed id', () => "x'%20OR%201=1"],
  ['a broken escape in the id', () => '%E0%A4%A'],
  [
    'a deleted subscription',
    () => {
      const { id } = create();
      softDeleteSubscription(db, id);
      return id;
    },
  ],
  [
    'a database that does not open',
    () => {
      const { id } = create();
      jest.mocked(getLocalDb).mockImplementation(() => {
        throw new Error('cannot open');
      });
      return id;
    },
  ],
])('%s shows "not found" with a way back', async (_, path) => {
  useSubscriptionSaved.setState('changed'); // an earlier save
  await open(path());
  expect(screen.getByText(NOT_FOUND)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Go to Subscriptions' }));
  await closed();
  expect(router.canDismiss()).toBe(false);
  expect(screen.queryByText('Changes saved.')).toBeNull();
  expect(screen.getByText('No subscriptions yet.')).toBeTruthy();
});

it('ignores every other parameter of a link', async () => {
  const row = create();
  const other = create({ customName: 'Pool' });
  jest.spyOn(console, 'warn').mockImplementation(); // the router says that it drops the second id
  await open(`${row.id}?price=1&customName=Evil&planId=p&saved=changed&id=${other.id}`);
  expect(field(/^Service/)).toHaveProp('value', 'Gym');
  await save();
  await closed();
  expect(getSubscription(db, row.id)).toEqual({ ...row, updatedAt: expect.any(String) });
  expect(getSubscription(db, other.id)).toEqual(other);
});

it('a link to another subscription while one is open shows and saves the other one', async () => {
  const [row, other] = [create(), create({ customName: 'Pool' })];
  await open(row.id);
  await fireEvent.changeText(field(/^Price/), '1');
  await act(() => router.navigate(`/edit/${other.id}`));
  expect(field(/^Service/)).toHaveProp('value', 'Pool');
  expect(field(/^Price/)).toHaveProp('value', '25,99');
  await fireEvent.changeText(field(/^Price/), '2');
  await save();
  await closed();
  expect(getSubscription(db, row.id)).toEqual(row);
  expect(getSubscription(db, other.id)).toMatchObject({ customName: 'Pool', amountCents: 200 });
});

it('another id in the same open screen replaces the form; a list of ids finds nothing', async () => {
  const [row, other] = [create(), create({ customName: 'Pool' })];
  await open(row.id);
  await fireEvent.changeText(field(/^Service/), 'Typed');
  await act(() => router.setParams({ id: other.id }));
  expect(field(/^Service/)).toHaveProp('value', 'Pool');
  await act(() => router.setParams({ id: [row.id, other.id] }));
  expect(screen.getByText(NOT_FOUND)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
});

it('saves and announces in French', async () => {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  announce.mockClear();
  const row = create({ amountCents: 129905 });
  await open(row.id);
  await act(() => i18n.changeLanguage('fr-CA'));
  expect(field(/^Prix/)).toHaveProp('value', '1299,05');
  await save('Enregistrer');
  await closed();
  expect(screen.getByText('Modifications enregistrées.')).toBeTruthy();
  expect(announce.mock.calls).toEqual([['Modifications enregistrées.']]);
  expect(getSubscription(db, row.id)).toEqual({ ...row, updatedAt: expect.any(String) });
});

it('has French titles and texts, and a Close button on iOS', async () => {
  Platform.OS = 'ios';
  await open('x');
  await act(() => i18n.changeLanguage('fr-CA'));
  const tree = JSON.stringify(screen.toJSON());
  expect(tree).toContain('Modifier l’abonnement');
  expect(tree).toContain('"Fermer"');
  expect(screen.getByText(/^Nous n’avons pas trouvé cet abonnement/)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Aller aux abonnements' })).toBeTruthy();
});
