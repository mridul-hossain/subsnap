// The form opened from a stored row: ids the catalog does not list, past dates and what a refresh may change.
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import type { FormPlan } from '@/components/subscription-form/plan-picker';
import type { CatalogService } from '@/components/subscription-form/service-picker';
import { SubscriptionForm } from '@/components/subscription-form/subscription-form';
import { toFormValues, type SubscriptionFields } from '@/domain/subscription-form';
import i18n, { initI18n } from '@/i18n';

jest.mock('@expo/ui/community/datetime-picker', () => ({ DateTimePicker: jest.fn(() => null) }));
jest.mock('expo-router/react-navigation', () => ({ useHeaderHeight: () => 56 }));
jest.mock('@/components/subscription-form/device', () => ({
  deviceToday: () => '2027-06-15',
  deviceDecimalMark: () => '.',
}));

const stored: SubscriptionFields = {
  ...{ serviceId: 'flix', planId: 'basic', customName: null },
  ...{ amountCents: 1000, currency: 'CAD', cycle: 'monthly', cycleDays: null },
  ...{ nextRenewal: '2027-07-10', isTrial: false, trialEnds: null },
};
const flix = { id: 'flix', name: 'Testflix', regions: ['CA'] };
const gym = { id: 'gym', name: 'Test Gym', regions: ['CA'] };
const basic: FormPlan = {
  ...{ id: 'basic', name: 'Basic', currency: 'CAD', cycle: 'monthly', amountCents: 1500 },
};
const plus: FormPlan = { ...basic, id: 'plus', name: 'Plus', amountCents: 2000 };
const onSave = jest.fn();

const form = (row: SubscriptionFields, services: CatalogService[], plans: FormPlan[]) => (
  <SubscriptionForm
    initialValues={toFormValues(row)}
    original={row}
    services={services}
    plansFor={(id) => (id === 'flix' ? plans : [])}
    region="CA"
    onSave={onSave}
  />
);
const open = (
  row: Partial<SubscriptionFields> = {},
  services: CatalogService[] = [],
  plans: FormPlan[] = [],
) => render(form({ ...stored, ...row }, services, plans));
/** What a catalog refresh does to the open form. */
const refresh = (services: CatalogService[], plans: FormPlan[]) =>
  screen.rerender(form(stored, services, plans));
const saved = async (label = 'Save') => {
  await fireEvent.press(screen.getByRole('button', { name: label }));
  await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
  return onSave.mock.lastCall[0];
};
const choose = (name: string) => fireEvent.press(screen.getByRole('radio', { name }));
const type = (text: string) => fireEvent.changeText(screen.getByLabelText('Service'), text);
const service = () => screen.getByLabelText('Service');
const currentPlan = () => screen.queryByRole('radio', { name: 'Your current plan', checked: true });

beforeAll(() => initI18n('en-CA'));
beforeEach(() => onSave.mockReset());
afterEach(() => i18n.changeLanguage('en-CA'));

it.each<[string, CatalogService[], FormPlan[]]>([
  ['an empty catalog', [], []],
  ['a retired service', [gym], []],
  ['a retired plan', [flix], [plus]],
  ['a plan that is yearly now', [flix], [{ ...basic, cycle: 'yearly' }]],
  ['a plan with another price', [flix], [basic]],
])('with %s, an unchanged save returns the stored values', async (_, services, plans) => {
  await open({}, services, plans);
  await refresh(services, [...plans]);
  expect(await saved()).toEqual(toFormValues(stored));
});

it('shows a fallback for a service without a name, never as text to save', async () => {
  await open();
  expect(service()).toHaveProp('value', '');
  expect(service()).toHaveProp('placeholder', 'Name unavailable');
  expect(screen.getByText(/^The name of your saved service/)).toBeTruthy();
  expect(service()).toHaveProp(
    'accessibilityHint',
    expect.stringMatching(/^The name of your saved service/),
  );
  expect(currentPlan()).toBeTruthy();
  await i18n.changeLanguage('fr-CA');
  await waitFor(() => expect(service()).toHaveProp('placeholder', 'Nom non disponible'));
  expect(screen.getByRole('radio', { name: 'Votre forfait actuel' })).toBeTruthy();
  expect((await saved('Enregistrer')).customName).toBe('');
});

it('shows the stored name of its own instead of the fallback', async () => {
  await open({ customName: 'Family TV' });
  expect(service()).toHaveProp('value', 'Family TV');
  expect(service().props.accessibilityHint).toBeUndefined();
  expect(screen.queryByText(/^The name of your saved service/)).toBeNull();
});

it('a name typed over the fallback replaces the service and its plan', async () => {
  await open();
  await type('Gym');
  expect(screen.queryByText('Plan')).toBeNull();
  await type('');
  expect(service()).toHaveProp('placeholder', 'Type a name');
  await type('Gym');
  expect(await saved()).toMatchObject({ serviceId: null, planId: null, customName: 'Gym' });
});

it('shows the name and plan once the first refresh brings them, and keeps the price', async () => {
  await open();
  await refresh([flix], [basic]);
  expect(service()).toHaveProp('value', 'Testflix');
  expect(screen.getByRole('radio', { name: 'Basic, Every month', checked: true })).toBeTruthy();
  expect(currentPlan()).toBeNull();
  expect(await saved()).toEqual(toFormValues(stored));
});

it.each(['US dollar (USD)', 'Every year', 'Not sure or another plan'])(
  '%s clears a plan that is not listed, not the price',
  async (to) => {
    await open({}, [flix], [plus]);
    await choose('Your current plan'); // already the choice: nothing happens
    expect(currentPlan()).toBeTruthy();
    await choose(to);
    expect(screen.getByText('Plan cleared.')).toBeTruthy();
    expect(screen.queryByRole('radio', { name: 'Your current plan' })).toBeNull();
    expect(await saved()).toMatchObject({ serviceId: 'flix', planId: null, price: '10.00' });
  },
);

it.each(['US dollar (USD)', 'Every year'])('%s clears a listed plan, not the price', async (to) => {
  await open({}, [flix], [basic]);
  await choose(to);
  expect(screen.getByRole('radio', { name: /^Not sure/, checked: true })).toBeTruthy();
  expect(await saved()).toMatchObject({ serviceId: 'flix', planId: null, price: '10.00' });
});

it('another service clears a plan that is not listed', async () => {
  await open({}, [gym]);
  await type('test g');
  await fireEvent.press(screen.getByRole('button', { name: 'Test Gym' }));
  expect(await saved()).toMatchObject({ serviceId: 'gym', planId: null, customName: '' });
});

it.each<[string, CatalogService[], FormPlan[], object]>([
  ['the service', [gym], [], { serviceId: null, planId: null, customName: 'Testflix' }],
  ['the plan', [flix], [plus], { serviceId: 'flix', planId: null, customName: '' }],
  [
    'the plan’s cycle',
    [flix],
    [{ ...basic, cycle: 'yearly' }],
    { serviceId: 'flix', planId: null, cycle: 'monthly' },
  ],
])('drops ids it did find once a refresh takes %s away', async (_, services, plans, expected) => {
  await open({}, [flix], [basic]);
  await refresh(services, plans);
  expect(await saved()).toMatchObject({ ...expected, price: '10.00' });
});

it.each<[string, FormPlan[]]>([
  ['removes it', [plus]],
  ['changes its currency', [{ ...basic, cycle: 'yearly', currency: 'USD' }]],
])('drops a stored plan id picked again with a new cycle once a refresh %s', async (_, plans) => {
  await open({}, [flix], [{ ...basic, cycle: 'yearly' }]);
  await choose('Basic, Every year');
  await refresh([flix], plans);
  expect(await saved()).toMatchObject({ planId: null, cycle: 'yearly' });
});

it('a tap on the plan that is already the choice changes nothing', async () => {
  await open({}, [flix], [basic]);
  await choose('Basic, Every month');
  expect(screen.getByLabelText(/^Price/)).toHaveProp('value', '10.00');
  expect(screen.queryByText(/^Price set to/)).toBeNull();
  expect(await saved()).toEqual(toFormValues(stored));
});

it('keeps the plan choices after the only one is cleared, also for a late refresh', async () => {
  await open({}, [flix]);
  const notSure = () => screen.queryByRole('radio', { name: /^Not sure/, checked: true });
  await choose('Not sure or another plan');
  expect(notSure()).toBeTruthy();
  await refresh([flix], [basic]);
  expect(notSure()).toBeTruthy();
  await choose('Basic, Every month');
  await refresh([flix], []);
  expect(notSure()).toBeTruthy();
  await refresh([gym], []); // the service goes, and its plan choices with it
  expect(screen.queryByText('Plan')).toBeNull();
  expect(await saved()).toMatchObject({ serviceId: null, planId: null, price: '15.00' });
});

it.each<[string, Partial<FormPlan>, string]>([
  ['cycle', { cycle: 'yearly' }, 'Basic, Every year'],
  ['currency', { currency: 'USD' }, 'Basic, Every month'],
])(
  'a listed plan with another %s is not the stored one, but can be picked',
  async (_, now, name) => {
    await open({}, [flix], [{ ...basic, ...now }]);
    expect(screen.getByRole('radio', { name: 'Every month', checked: true })).toBeTruthy();
    expect(currentPlan()).toBeTruthy();
    expect(screen.getByRole('radio', { name, checked: false })).toBeTruthy();
    await choose('Your current plan'); // already the choice: nothing happens
    expect(await saved()).toEqual(toFormValues(stored));
    await screen.unmount();
    onSave.mockReset();
    await open({}, [flix], [{ ...basic, ...now }]);
    await choose(name);
    expect(screen.getByRole('radio', { name, checked: true })).toBeTruthy();
    expect(screen.queryByRole('radio', { name: 'Your current plan' })).toBeNull();
    expect(await saved()).toMatchObject({ planId: 'basic', price: '15.00', ...now });
  },
);

it('a removed service does not overwrite the stored name of its own', async () => {
  await open({ customName: 'Family TV' }, [flix]);
  await refresh([gym], []);
  expect(await saved()).toMatchObject({ serviceId: null, customName: 'Family TV' });
});

it.each([
  ['nextRenewal', '2027-05-11', 'The next renewal must be today or later.'],
  ['trialEnds', '2027-05-02', 'The trial must end today or later.'],
])('accepts unchanged past dates, but not another past %s', async (name, date, message) => {
  const past = { nextRenewal: '2027-05-10', isTrial: true, trialEnds: '2027-05-01' };
  await open(past);
  expect(await saved()).toMatchObject(past);
  await screen.unmount();
  onSave.mockReset();
  const row = { ...stored, ...past };
  await render(
    <SubscriptionForm
      initialValues={{ ...toFormValues(row), [name]: date }}
      original={row}
      services={[]}
      plansFor={() => []}
      region="CA"
      onSave={onSave}
    />,
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByText(message)).toBeTruthy();
  expect(onSave).not.toHaveBeenCalled();
});
