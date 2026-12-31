import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo, Platform } from 'react-native';

import { goToField } from '@/components/subscription-form/form-screen';
import { SubscriptionForm } from '@/components/subscription-form/subscription-form';
import { emptyFormValues } from '@/domain/subscription-form';
import i18n, { initI18n } from '@/i18n';

jest.mock('@expo/ui/community/datetime-picker', () => ({ DateTimePicker: jest.fn(() => null) }));
jest.mock('expo-router/react-navigation', () => ({ useHeaderHeight: () => 56 }));
jest.mock('@/components/subscription-form/device', () => ({
  deviceToday: () => '2027-06-15',
  deviceDecimalMark: () => ',',
}));
jest.mock('@/components/subscription-form/form-screen', () => ({
  ...jest.requireActual('@/components/subscription-form/form-screen'),
  goToField: jest.fn(),
}));

const services = [
  { id: 'flix', name: 'Testflix', regions: ['CA'] },
  { id: 'gym', name: 'Test Gym', regions: ['CA'] },
];
const plan = { currency: 'USD', cycle: 'yearly' } as const;
const plans = [
  { ...plan, id: 'silver', name: 'Silver', amountCents: 9950 },
  { ...plan, id: 'bare', name: 'Bare', amountCents: null },
];
const onSave = jest.fn();
const os = Platform.OS;

const open = () =>
  render(
    <SubscriptionForm
      initialValues={emptyFormValues('CAD')}
      services={services}
      plansFor={(id) => (id === 'flix' ? plans : [])}
      region="CA"
      onSave={onSave}
    />,
  );
const type = (label: RegExp, text: string) =>
  fireEvent.changeText(screen.getByLabelText(label), text);
const choose = (name: string) => fireEvent.press(screen.getByRole('radio', { name }));
const suggest = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const pickDate = async (name: RegExp, day: number) => {
  await fireEvent.press(screen.getByRole('button', { name }));
  const { onValueChange } = jest.mocked(DateTimePicker).mock.lastCall![0];
  await act(() => onValueChange?.({} as never, new Date(2027, 6, day, 12)));
};
const save = () => fireEvent.press(screen.getByRole('button', { name: 'Save' }));
const fill = async () => {
  await type(/^Service/, 'My gym');
  await type(/^Price/, '25');
  await pickDate(/^Next renewal/, 10);
};
const price = () => screen.getByLabelText(/^Price/).props.value;

beforeAll(() => initI18n('en-CA'));
beforeEach(() => {
  jest.clearAllMocks();
  onSave.mockReset();
  Platform.OS = 'android';
});
afterEach(async () => {
  Platform.OS = os;
  await i18n.changeLanguage('en-CA');
});

it('saves a custom name, once for a double tap', async () => {
  await open();
  await fill();
  const { onClick } = screen.getByRole('button', { name: 'Save' }).props;
  await act(() => {
    onClick({});
    onClick({});
  });
  await waitFor(() => expect(onSave).toHaveBeenCalled());
  // A quick save never shows as busy or disabled, yet another tap does nothing.
  expect(screen.getByRole('button', { name: 'Save', busy: false, disabled: false })).toBeTruthy();
  await save();
  expect(onSave).toHaveBeenCalledTimes(1);
  expect(onSave).toHaveBeenCalledWith({
    ...emptyFormValues('CAD'),
    customName: 'My gym',
    price: '25',
    nextRenewal: '2027-07-10',
  });
});

it('a picked service replaces the typed text; its plan fills price, currency and cycle', async () => {
  await open();
  await type(/^Service/, 'testf');
  await suggest('Testflix');
  await choose('Silver, Every year');
  expect(price()).toBe('99,50');
  await pickDate(/^Next renewal/, 10);
  await save();
  await waitFor(() => expect(onSave).toHaveBeenCalled());
  expect(onSave.mock.lastCall[0]).toMatchObject({
    serviceId: 'flix',
    planId: 'silver',
    customName: '',
    price: '99,50',
    currency: 'USD',
    cycle: 'yearly',
  });
});

it('changing the service clears the plan and its price; a typed price stays', async () => {
  await open();
  await type(/^Service/, 'testf');
  await suggest('Testflix');
  await choose('Silver, Every year');
  await choose('Bare, Every year');
  expect(price()).toBe('');
  await choose('Silver, Every year');
  await type(/^Service/, 'test g');
  expect(price()).toBe('');
  expect(screen.queryByText('Plan')).toBeNull();
  await type(/^Price/, '12');
  await suggest('Test Gym');
  expect(price()).toBe('12');
  await pickDate(/^Next renewal/, 10);
  await save();
  await waitFor(() => expect(onSave).toHaveBeenCalled());
  expect(onSave.mock.lastCall[0]).toMatchObject({ serviceId: 'gym', planId: null, price: '12' });
});

it.each(['Every month', 'Canadian dollar (CAD)'])('%s drops a plan it does not fit', async (to) => {
  await open();
  await type(/^Service/, 'testf');
  await suggest('Testflix');
  await choose('Silver, Every year');
  await choose('Every year'); // the plan's own cycle keeps it
  expect(price()).toBe('99,50');
  await choose(to);
  expect(price()).toBe('');
  expect(screen.getByRole('radio', { name: /^Not sure/, checked: true })).toBeTruthy();
  await choose('Silver, Every year');
  await type(/^Price/, '12');
  await choose(to);
  expect(price()).toBe('12');
  expect(screen.getByRole('radio', { name: to, checked: true })).toBeTruthy();
});

it('says what a plan filled in, and what a change cleared', async () => {
  const filled = 'Price set to US$99.50, every year.';
  const cleared = 'Plan and price cleared. Enter the new price.';
  await open();
  await choose('Every week'); // nothing to clear yet
  expect(screen.queryByText(/cleared/)).toBeNull();
  await type(/^Service/, 'testf');
  await suggest('Testflix');
  await choose('Silver, Every year');
  const region = screen.getByText(filled).parent!;
  expect(region.props.accessibilityLiveRegion).toBe('polite');
  await choose('Every month');
  expect(screen.queryByText(filled)).toBeNull();
  expect(screen.getByText(cleared).parent).toBe(region); // stays mounted, or Android would not speak it
  await choose('Every week'); // nothing more to clear: the text still holds
  expect(screen.getByText(cleared)).toBeTruthy();
  await type(/^Price/, '1');
  expect(region).toBeEmptyElement();

  await choose('Bare, Every year');
  expect(
    screen.getByText('Currency and billing cycle set: USD, every year. Enter the price.'),
  ).toBeTruthy();
  await type(/^Price/, '12');
  await choose('Canadian dollar (CAD)'); // the typed price stays
  expect(screen.getByText('Plan cleared.')).toBeTruthy();
  await choose('Silver, Every year');
  await act(() => i18n.changeLanguage('fr-CA'));
  expect(screen.getByText('Prix fixé à 99,50 $ US, chaque année.')).toBeTruthy();
});

it('never says "set to" after the plan or its price is gone', async () => {
  const note = () => screen.queryByText(/^Price set to|^Currency and|cleared/)?.props.children;
  await open();
  await type(/^Service/, 'testf');
  await suggest('Testflix');
  await choose('Silver, Every year');
  await choose('Bare, Every year');
  expect([note(), price()]).toEqual([
    'Currency and billing cycle set: USD, every year. Enter the price.',
    '',
  ]);
  await choose('Not sure or another plan');
  expect(note()).toBe('Plan cleared.');

  await choose('Silver, Every year');
  await type(/^Price/, '12');
  expect(note()).toBeUndefined();
  await choose('Canadian dollar (CAD)');
  expect([note(), price()]).toEqual(['Plan cleared.', '12']);

  await choose('Silver, Every year');
  await type(/^Service/, 'test g');
  const cleared = 'Plan and price cleared. Enter the new price.';
  expect([note(), price()]).toEqual([cleared, '']);
  await suggest('Test Gym');
  expect(note()).toBe(cleared); // still true
  await type(/^Price/, '7');
  expect(note()).toBeUndefined();
});

it('shows and speaks only the error while the price has one', async () => {
  Platform.OS = 'ios'; // announces each text it shows
  const speak = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions');
  const spoken = () => speak.mock.calls.map(([text]) => text);
  const invalid = 'Enter a price like 9.99 or 1299.00.';
  await open();
  await type(/^Service/, 'testf');
  await suggest('Testflix');
  await choose('Bare, Every year');
  const region = screen.getByText(/^Currency and/).parent!;
  await save();
  expect(await screen.findByText(invalid)).toBeTruthy();
  expect(region).toBeEmptyElement();

  await choose('Silver, Every year');
  await waitFor(() => expect(region).toHaveTextContent(/^Price set to/));
  expect(screen.queryByText(invalid)).toBeNull();
  speak.mockClear();
  await choose('Every month'); // clears the price, which is an error now
  expect(await screen.findByText(invalid)).toBeTruthy();
  expect(region).toBeEmptyElement();
  expect(spoken()).toEqual([invalid]);
});

it('shows every error and goes to the first invalid field, in screen order', async () => {
  await open();
  await choose('Custom');
  await fireEvent.press(screen.getByRole('switch', { name: 'Free trial' }));
  await save();
  expect(await screen.findAllByRole('alert')).toHaveLength(5);
  await waitFor(() => expect(goToField).toHaveBeenCalledTimes(1));
  expect(jest.mocked(goToField).mock.lastCall![2]).toBe(true);
  expect(onSave).not.toHaveBeenCalled();

  await fill(); // each error goes away as its field is fixed
  await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(2));
  await choose('Every month');
  await save();
  await waitFor(() => expect(goToField).toHaveBeenCalledTimes(2));
  expect(jest.mocked(goToField).mock.lastCall![2]).toBe(false); // the trial end button
});

it('checks the trial end against the renewal, and ignores it once the trial is off', async () => {
  await open();
  await fill();
  await fireEvent.press(screen.getByRole('switch', { name: 'Free trial' }));
  await pickDate(/^Trial ends/, 20);
  await save();
  expect(await screen.findByText('The trial can’t end after the next renewal.')).toBeTruthy();
  await pickDate(/^Next renewal/, 25);
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  await fireEvent.press(screen.getByRole('switch', { name: 'Free trial' }));
  expect(screen.queryByRole('button', { name: /^Trial ends/ })).toBeNull();
  await save();
  await waitFor(() => expect(onSave).toHaveBeenCalled());
});

it('a failed save says so in French, keeps the text and can be retried', async () => {
  await open();
  await fill();
  await act(() => i18n.changeLanguage('fr-CA'));
  onSave.mockRejectedValueOnce(new Error('CHECK constraint failed'));
  const button = () => screen.getByRole('button', { name: 'Enregistrer' });
  await fireEvent.press(button());
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Votre abonnement n’a pas été enregistré. Réessayez.',
  );
  expect(screen.getByLabelText('Service')).toHaveProp('value', 'My gym');
  await fireEvent.press(button());
  await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
  expect(screen.queryByRole('alert')).toBeNull();
});
