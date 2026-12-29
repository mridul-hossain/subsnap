import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { runInThisContext } from 'vm';

import { DateField } from '@/components/form/date-field';
import i18n, { initI18n } from '@/i18n';

jest.mock('@expo/ui/community/datetime-picker', () => {
  const { Text } = jest.requireActual('react-native');
  return { DateTimePicker: jest.fn(() => <Text>picker</Text>) };
});
const picker = () => jest.mocked(DateTimePicker).mock.lastCall![0];

// Jest hands tests a copy of process.env; only the real one moves the engine's time zone.
const realEnv = runInThisContext('process.env') as NodeJS.ProcessEnv;
const originalTz = realEnv.TZ;
const os = Platform.OS;

beforeAll(() => initI18n('en-CA'));
beforeEach(() => jest.mocked(DateTimePicker).mockClear());
afterEach(async () => {
  Platform.OS = os;
  if (originalTz === undefined) delete realEnv.TZ;
  else realEnv.TZ = originalTz;
  jest.useRealTimers();
  await i18n.changeLanguage('en-CA');
});

const onChange = jest.fn();
const dateField = {
  label: 'Renews',
  placeholder: 'Choose a date',
  confirmLabel: 'OK',
  cancelLabel: 'Cancel',
  onChange,
};

describe.each([
  ['America/Vancouver', 1],
  ['Pacific/Auckland', -1],
])('DateField in %s', (zone, side) => {
  beforeEach(() => {
    onChange.mockClear();
    realEnv.TZ = zone;
  });

  it('keeps the calendar day in and out', async () => {
    // The zone really changed. Only the side of UTC: BC's winter offset depends on the tz data (2026b: no more DST).
    expect(Math.sign(new Date(2027, 0, 1).getTimezoneOffset())).toBe(side);
    Platform.OS = 'android';
    await render(<DateField {...dateField} value="2027-01-01" minimumDate="2026-12-31" />);
    await fireEvent.press(screen.getByRole('button', { name: 'Renews, January 1, 2027' }));
    expect(picker().value.toDateString()).toBe('Fri Jan 01 2027');
    expect(picker().minimumDate?.toDateString()).toBe('Thu Dec 31 2026');
    const { onValueChange } = picker();
    await act(() => onValueChange?.({} as never, new Date(2027, 2, 5, 0, 0)));
    await act(() => onValueChange?.({} as never, new Date(2027, 2, 5, 23, 59)));
    expect(onChange.mock.calls).toEqual([['2027-03-05'], ['2027-03-05']]);
  });

  it('starts from the local day, not the UTC day', async () => {
    jest.useFakeTimers({ now: new Date(2027, 0, 1, side > 0 ? 23 : 1), doNotFake: ['nextTick'] });
    Platform.OS = 'ios';
    await render(<DateField {...dateField} value={null} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Renews, Choose a date' }));
    expect(onChange).toHaveBeenCalledWith('2027-01-01');
    expect(screen.getByRole('button', { expanded: true })).toBeTruthy();
  });
});

it('DateField closes the Android dialog on dismiss and keeps the value', async () => {
  onChange.mockClear();
  Platform.OS = 'android';
  await i18n.changeLanguage('fr-CA');
  await render(<DateField {...dateField} value="2027-01-15" />);
  await fireEvent.press(screen.getByRole('button', { name: 'Renews, 15 janvier 2027' }));
  expect(screen.getByText('picker')).toBeTruthy();
  await act(() => picker().onDismiss?.());
  expect(screen.queryByText('picker')).toBeNull();
  expect(onChange).not.toHaveBeenCalled();
});
