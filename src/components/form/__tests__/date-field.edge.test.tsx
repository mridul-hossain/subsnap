import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Platform, StyleSheet } from 'react-native';
import { runInThisContext } from 'vm';

import { DateField } from '@/components/form/date-field';
import { MinTouchTarget } from '@/constants/theme';
import i18n, { initI18n } from '@/i18n';

type Dialog = {
  initialDate: string;
  selectableDates?: { start?: Date; end?: Date };
  confirmButtonLabel?: string;
  dismissButtonLabel?: string;
  onDateSelected: (utcDay: Date | null) => void;
  onDismissRequest: () => void;
};

// Expo's real Android wrapper over a fake Material dialog, so its local-day <-> UTC-day conversion is tested too.
const mockDialog = jest.fn((_: Dialog) => null);
jest.mock('@expo/ui/community/datetime-picker', () =>
  jest.requireActual(
    '../../../../node_modules/@expo/ui/build/community/datetime-picker/DateTimePicker.android.js',
  ),
);
jest.mock('../../../../node_modules/@expo/ui/build/jetpack-compose/DatePicker', () => ({
  DatePickerDialog: (props: Dialog) => mockDialog(props),
}));
jest.mock('../../../../node_modules/@expo/ui/build/jetpack-compose/Host', () => ({
  Host: ({ children }: { children: React.ReactNode }) => children,
}));
const dialog = () => mockDialog.mock.lastCall![0];

// Jest hands tests a copy of process.env; only the real one moves the engine's time zone.
const realEnv = runInThisContext('process.env') as NodeJS.ProcessEnv;
const originalTz = realEnv.TZ;
const os = Platform.OS;
const onChange = jest.fn();
const field = {
  label: 'Renews',
  placeholder: 'Choose a date',
  confirmLabel: 'OK',
  cancelLabel: 'Cancel',
  onChange,
};
const open = () => fireEvent.press(screen.getByRole('button'));

beforeAll(() => initI18n('en-CA'));
beforeEach(() => {
  onChange.mockClear();
  mockDialog.mockClear();
  Platform.OS = 'android';
});
afterEach(async () => {
  Platform.OS = os;
  if (originalTz === undefined) delete realEnv.TZ;
  else realEnv.TZ = originalTz;
  jest.useRealTimers();
  await i18n.changeLanguage('en-CA');
});

describe.each(['America/Vancouver', 'America/St_Johns', 'Pacific/Auckland', 'UTC'])('%s', (tz) => {
  // Around the 2027 clock changes in Canada and New Zealand, a leap day and the year end.
  it.each([
    ['2027-03-13', '2027-03-14', 'March 14, 2027'],
    ['2027-03-14', '2027-03-15', 'March 15, 2027'],
    ['2027-11-06', '2027-11-07', 'November 7, 2027'],
    ['2027-04-03', '2027-04-04', 'April 4, 2027'],
    ['2027-09-25', '2027-09-26', 'September 26, 2027'],
    ['2028-02-28', '2028-02-29', 'February 29, 2028'],
    ['2027-12-31', '2028-01-01', 'January 1, 2028'],
  ])('%s opens on that day and picks %s', async (from, to, spoken) => {
    realEnv.TZ = tz;
    await render(<DateField {...field} value={from} />);
    await open();
    expect(dialog().initialDate).toBe(`${from}T00:00:00.000Z`);
    await act(() => dialog().onDateSelected(new Date(`${to}T00:00:00Z`)));
    expect(onChange.mock.calls).toEqual([[to]]);
    await screen.rerender(<DateField {...field} value={to} />);
    expect(screen.getByRole('button', { name: `Renews, ${spoken}` })).toBeTruthy();
  });

  it.each([
    [0, null],
    [23, ''],
  ])('an empty field starts from the local day at %i h (value %j)', async (hour, value) => {
    realEnv.TZ = tz;
    jest.useFakeTimers({ now: new Date(2027, 5, 30, hour, 30), doNotFake: ['nextTick'] });
    await render(<DateField {...field} value={value} />);
    await open();
    expect(dialog().initialDate).toBe('2027-06-30T00:00:00.000Z');
  });
});

it('Android: opening an empty field picks nothing; Cancel or Back leaves it empty and it reopens', async () => {
  await render(<DateField {...field} value={null} />);
  await open();
  expect(dialog()).toMatchObject({ confirmButtonLabel: 'OK', dismissButtonLabel: 'Cancel' });
  await act(() => dialog().onDismissRequest());
  expect(onChange).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Renews, Choose a date' })).toBeTruthy();
  mockDialog.mockClear();
  await screen.rerender(<DateField {...field} value={null} />);
  expect(mockDialog).not.toHaveBeenCalled(); // really closed
  await open();
  expect(mockDialog).toHaveBeenCalled();
});

it('Android: OK closes the dialog, also when the day is unchanged', async () => {
  await render(<DateField {...field} value="2027-01-15" />);
  await open();
  await act(() => dialog().onDateSelected(new Date('2027-01-15T00:00:00Z')));
  expect(onChange.mock.calls).toEqual([['2027-01-15']]);
  mockDialog.mockClear();
  await screen.rerender(<DateField {...field} value="2027-01-15" />);
  expect(mockDialog).not.toHaveBeenCalled();
});

it('minimumDate limits the dialog, and an older value lowers it to itself', async () => {
  await render(<DateField {...field} value="2027-02-01" minimumDate="2027-01-10" />);
  await open();
  expect(dialog().selectableDates?.start?.toDateString()).toBe('Sun Jan 10 2027');
  await screen.rerender(<DateField {...field} value="2026-12-01" minimumDate="2027-01-10" />);
  expect(dialog().initialDate).toBe('2026-12-01T00:00:00.000Z');
  expect(dialog().selectableDates?.start?.toDateString()).toBe('Tue Dec 01 2026');
  await act(() => dialog().onDismissRequest());
  expect(onChange).not.toHaveBeenCalled();
});

it.each([
  ['en-CA', 'February 1, 2027'],
  ['en-US', 'February 1, 2027'],
  ['fr-CA', '1 février 2027'],
])('shows and speaks the date in %s, with its error', async (locale, date) => {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions');
  Platform.OS = 'ios';
  await i18n.changeLanguage(locale);
  await render(<DateField {...field} value="2027-02-01" error="Invalid" />);
  expect(screen.getByText(date)).toBeTruthy();
  const button = screen.getByRole('button', { name: `Renews, ${date}, Invalid` });
  expect(StyleSheet.flatten(button.props.style).minHeight).toBe(MinTouchTarget);
  expect(screen.getByRole('alert')).toHaveTextContent('Invalid');
  expect(announce).toHaveBeenCalledWith('Invalid', { queue: true });
});

it.each([
  ['a set date', undefined],
  ['a date before the minimum', '2027-02-01'],
])('iOS: %s unfolds and folds the calendar without changing it', async (_, minimumDate) => {
  Platform.OS = 'ios';
  await render(<DateField {...field} value="2027-01-15" minimumDate={minimumDate} />);
  await open();
  expect(screen.getByRole('button', { expanded: true })).toBeTruthy();
  await open();
  expect(screen.getByRole('button', { expanded: false })).toBeTruthy();
  expect(onChange).not.toHaveBeenCalled();
});

it.each(['America/Vancouver', 'Pacific/Auckland'])(
  'Android in %s: OK without a change gives an old date back as it was',
  async (tz) => {
    realEnv.TZ = tz;
    await render(<DateField {...field} value="2026-12-31" minimumDate="2027-01-10" />);
    await open();
    await act(() => dialog().onDateSelected(new Date(dialog().initialDate)));
    expect(onChange.mock.calls).toEqual([['2026-12-31']]);
  },
);

it.each([
  [undefined, '2027-06-30'],
  ['2027-07-15', '2027-07-15'],
])('an empty string with minimum %s starts from %s on both platforms', async (minimum, start) => {
  jest.useFakeTimers({ now: new Date(2027, 5, 30, 23), doNotFake: ['nextTick'] });
  await render(<DateField {...field} value="" minimumDate={minimum} />);
  expect(screen.getByRole('button', { name: 'Renews, Choose a date' })).toBeTruthy();
  await open();
  expect(dialog().initialDate).toBe(`${start}T00:00:00.000Z`);
  await act(() => dialog().onDismissRequest());
  expect(onChange).not.toHaveBeenCalled();
  Platform.OS = 'ios';
  await screen.rerender(<DateField {...field} value="" minimumDate={minimum} />);
  await open();
  expect(onChange.mock.calls).toEqual([[start]]); // known iOS limit: opening picks the start date
});
