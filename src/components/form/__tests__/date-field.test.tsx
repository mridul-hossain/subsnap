import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { createRef } from 'react';
import { AccessibilityInfo, Keyboard, Platform, type HostInstance } from 'react-native';
import { runInThisContext } from 'vm';

import { DateField } from '@/components/form/date-field';
import { REFOCUS_AFTER_CLOSE_MS } from '@/components/form/screen-reader-focus';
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
beforeEach(() => jest.clearAllMocks());
afterEach(async () => {
  Platform.OS = os;
  if (originalTz === undefined) delete realEnv.TZ;
  else realEnv.TZ = originalTz;
  jest.useRealTimers();
  jest.restoreAllMocks();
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

it.each(['OK', 'Cancel'])(
  'Android: %s gives screen-reader focus back to the button',
  async (how) => {
    Platform.OS = 'android';
    const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockReturnValue();
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    const ref = createRef<HostInstance>();
    await render(<DateField {...dateField} ref={ref} value="2027-01-15" />);
    await fireEvent.press(screen.getByRole('button'));
    expect(dismiss).toHaveBeenCalledTimes(1);
    await act(() =>
      how === 'OK'
        ? picker().onValueChange?.({} as never, new Date(2027, 0, 16, 12))
        : picker().onDismiss?.(),
    );
    await screen.rerender(<DateField {...dateField} ref={ref} value="2027-01-16" />);
    expect(send).not.toHaveBeenCalled(); // the dialog is still fading out
    // Only the count: printing the button on every try would take longer than the timeout.
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1), {
      timeout: REFOCUS_AFTER_CLOSE_MS * 4,
    });
    const [target, event] = send.mock.lastCall!;
    expect(target === ref.current && target !== null).toBe(true);
    expect(event).toBe('viewHoverEnter');
  },
);

it.each(['unmounting', 'opening again'])(
  'Android: %s before the delay ends moves no focus',
  async (how) => {
    Platform.OS = 'android';
    const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockReturnValue();
    await render(<DateField {...dateField} value="2027-01-15" />);
    await fireEvent.press(screen.getByRole('button'));
    await act(() => picker().onDismiss?.());
    if (how === 'unmounting') await screen.unmount();
    else await fireEvent.press(screen.getByRole('button'));
    await act(() => new Promise((done) => setTimeout(done, REFOCUS_AFTER_CLOSE_MS + 100)));
    expect(send).not.toHaveBeenCalled();
  },
);

it('iOS: folding the calendar leaves screen-reader focus alone', async () => {
  Platform.OS = 'ios';
  const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockReturnValue();
  await render(<DateField {...dateField} value="2027-01-15" />);
  await fireEvent.press(screen.getByRole('button'));
  await fireEvent.press(screen.getByRole('button'));
  await act(() => new Promise((done) => setTimeout(done, REFOCUS_AFTER_CLOSE_MS + 100)));
  expect(send).not.toHaveBeenCalled();
});
