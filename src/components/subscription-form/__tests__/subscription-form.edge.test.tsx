// Limits, dates away from UTC, and saves that fail or outlive the form. Uses the real device helpers.
import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { runInThisContext } from 'vm';

import { SubscriptionForm } from '@/components/subscription-form/subscription-form';
import { emptyFormValues, type FormValues } from '@/domain/subscription-form';
import i18n, { initI18n } from '@/i18n';

jest.mock('@expo/ui/community/datetime-picker', () => ({ DateTimePicker: jest.fn(() => null) }));
jest.mock('expo-router/react-navigation', () => ({ useHeaderHeight: () => 56 }));

// Jest hands tests a copy of process.env; only the real one moves the engine's time zone.
const realEnv = runInThisContext('process.env') as NodeJS.ProcessEnv;
const originalTz = realEnv.TZ;
const os = Platform.OS;
const onSave = jest.fn();
const valid: FormValues = {
  ...emptyFormValues('CAD'),
  ...{ customName: 'Gym', price: '25', nextRenewal: '2099-06-10' },
};

const open = (patch: Partial<FormValues> = {}) =>
  render(
    <SubscriptionForm
      initialValues={{ ...valid, ...patch }}
      services={[]}
      plansFor={() => []}
      region="CA"
      onSave={onSave}
    />,
  );
const save = (name = 'Save') => fireEvent.press(screen.getByRole('button', { name }));
/** Presses Save without waiting for the save to end: fireEvent would wait for it. */
const startSave = async (taps = 1) => {
  const { onClick } = screen.getByRole('button', { name: 'Save' }).props;
  await act(async () => {
    for (let i = 0; i < taps; i++) onClick({});
  });
};
const alerts = () => screen.queryAllByRole('alert').map((a) => a.props.children);
/** Only Date is faked: the form and the test library need real timers. */
const setNow = (now: Date) =>
  jest.useFakeTimers({
    now,
    doNotFake: [
      ...(['nextTick', 'queueMicrotask', 'setImmediate', 'clearImmediate'] as const),
      ...(['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] as const),
      ...(['performance', 'hrtime', 'requestAnimationFrame', 'cancelAnimationFrame'] as const),
    ],
  });

beforeAll(() => initI18n('en-CA'));
beforeEach(() => {
  onSave.mockReset();
  Platform.OS = 'android';
});
afterEach(async () => {
  Platform.OS = os;
  if (originalTz === undefined) delete realEnv.TZ;
  else realEnv.TZ = originalTz;
  jest.useRealTimers();
  jest.restoreAllMocks();
  await i18n.changeLanguage('en-CA');
});

it.each(['1', '3660'])('accepts a custom cycle of %s days', async (cycleDays) => {
  await open({ cycle: 'custom', cycleDays });
  await save();
  await waitFor(() => expect(onSave).toHaveBeenCalled());
  expect(onSave.mock.lastCall[0]).toMatchObject({ cycle: 'custom', cycleDays });
});

it.each(['', '0', '3661', '1.5'])('rejects a custom cycle of "%s" days', async (cycleDays) => {
  await open({ cycle: 'custom', cycleDays });
  await save();
  expect(await screen.findByText('Enter a number of days from 1 to 3660.')).toBeTruthy();
  expect(onSave).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('radio', { name: 'Every month' }));
  await save(); // the hidden day count no longer matters
  await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
});

it('shows every error in French, and in English after a language change', async () => {
  await i18n.changeLanguage('fr-CA');
  await open({ customName: ' ', price: '-9,99', nextRenewal: '', cycle: 'custom', isTrial: true });
  await save('Enregistrer');
  await waitFor(() =>
    expect(alerts()).toEqual([
      'Choisissez un service ou entrez un nom.',
      'Le prix ne peut pas être négatif.',
      'Entrez un nombre de jours de 1 à\u00a03660.',
      'Choisissez la date du prochain renouvellement.',
      'Choisissez la date de fin de l’essai.',
    ]),
  );
  await act(() => i18n.changeLanguage('en-US'));
  expect(alerts()).toContain('The price can’t be negative.');
});

// One zone behind UTC and one ahead, at an hour when the UTC day is another day.
describe.each([
  ['America/Toronto', 23],
  ['Pacific/Auckland', 1],
])('in %s at %i h', (zone, hour) => {
  beforeEach(() => {
    realEnv.TZ = zone;
    setNow(new Date(2027, 5, 15, hour, 30));
    expect(new Date().toISOString().slice(0, 10)).not.toBe('2027-06-15');
  });

  it('the first day to pick is the local day, and it can be saved', async () => {
    await open({ nextRenewal: '', isTrial: true });
    for (const name of [/^Next renewal/, /^Trial ends/]) {
      await fireEvent.press(screen.getByRole('button', { name }));
      const { minimumDate, onValueChange } = jest.mocked(DateTimePicker).mock.lastCall![0];
      expect(minimumDate?.toDateString()).toBe('Tue Jun 15 2027');
      await act(() => onValueChange?.({} as never, new Date(2027, 5, 15, 0, 0)));
    }
    await save();
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const today = '2027-06-15';
    expect(onSave.mock.lastCall[0]).toMatchObject({ nextRenewal: today, trialEnds: today });
  });

  it('yesterday is refused, also when the form stayed open past midnight', async () => {
    await open({ nextRenewal: '2027-06-15', isTrial: true, trialEnds: '2027-06-15' });
    setNow(new Date(2027, 5, 16, 0, 5));
    await save();
    await waitFor(() =>
      expect(alerts()).toEqual([
        'The next renewal must be today or later.',
        'The trial must end today or later.',
      ]),
    );
    expect(onSave).not.toHaveBeenCalled();
  });
});

it('Save is busy during a slow save, and a retry after a failure saves once', async () => {
  let fail!: (e: Error) => void;
  onSave.mockReturnValueOnce(new Promise((_, reject) => (fail = reject)));
  await open();
  await startSave();
  await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
  expect(
    await screen.findByRole('button', { name: 'Save', disabled: true, busy: true }),
  ).toBeTruthy();
  await act(async () => fail(new Error('disk full')));
  expect(alerts()).toEqual(['Your subscription wasn’t saved. Try again.']);
  await startSave(2);
  await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
  expect(onSave.mock.calls[1]).toEqual(onSave.mock.calls[0]);
  expect(alerts()).toEqual([]);
});

it.each(['resolves', 'rejects'])('a save that %s after the form closed is quiet', async (how) => {
  const logged = jest.spyOn(console, 'error');
  let end!: () => void;
  onSave.mockReturnValue(
    new Promise<void>((resolve, reject) => {
      end = how === 'resolves' ? resolve : () => reject(new Error('disk full'));
    }),
  );
  await open();
  await startSave();
  await waitFor(() => expect(onSave).toHaveBeenCalled());
  await screen.unmount();
  await act(async () => end());
  expect(logged).not.toHaveBeenCalled();
});
