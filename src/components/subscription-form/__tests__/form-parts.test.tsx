import { getLocales } from 'expo-localization';
import { render, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo, Platform, Text } from 'react-native';

import {
  deviceDecimalMark,
  deviceRegion,
  deviceToday,
} from '@/components/subscription-form/device';
import { errorText } from '@/components/subscription-form/error-text';
import { FormScreen, goToField } from '@/components/subscription-form/form-screen';
import type { FormErrorCode } from '@/domain/subscription-form';
import i18n, { initI18n } from '@/i18n';

jest.mock('expo-localization', () => ({ getLocales: jest.fn(() => []) }));
jest.mock('expo-router/react-navigation', () => ({ useHeaderHeight: () => 56 }));

const os = Platform.OS;
beforeAll(() => initI18n('en-CA'));
afterEach(() => {
  Platform.OS = os;
  jest.restoreAllMocks();
});

// A record, so a new code without a text fails the type check here first.
const CODES: Record<FormErrorCode, true> = {
  nameRequired: true,
  nameTooLong: true,
  priceInvalid: true,
  priceNegative: true,
  priceTooHigh: true,
  renewalRequired: true,
  renewalPast: true,
  cycleDaysInvalid: true,
  trialEndRequired: true,
  trialEndPast: true,
  trialEndAfterRenewal: true,
};

it.each(['en-CA', 'en-US', 'fr-CA'])('every error code has its own %s text', async (locale) => {
  const t = i18n.getFixedT(locale);
  const texts = Object.keys(CODES).map((code) => errorText(t, code));
  const unknown = t('subscriptionForm.errors.unknown');
  expect(new Set([...texts, unknown]).size).toBe(texts.length + 1);
  expect(errorText(t, 'cycleDaysInvalid')).toContain('3660');
  expect(errorText(t, 'Too big: expected string to have <=200 characters')).toBe(unknown);
  expect(errorText(t, '')).toBe(unknown);
  expect(errorText(t, undefined)).toBeUndefined();
});

it.each([
  ['US', '.', 'US', '.'],
  ['CA', ',', 'CA', ','],
  ['FR', ',', 'CA', ','],
  [null, null, 'CA', '.'],
])('device region %s, decimal mark %s', (regionCode, decimalSeparator, region, mark) => {
  jest.mocked(getLocales).mockReturnValue([{ regionCode, decimalSeparator }] as never);
  expect(deviceRegion()).toBe(region);
  expect(deviceDecimalMark()).toBe(mark);
});

it('today is the local calendar day', () => {
  expect(deviceToday(new Date(2027, 5, 1, 0, 5))).toBe('2027-06-01');
  expect(deviceToday(new Date(2027, 5, 1, 23, 55))).toBe('2027-06-01');
});

it('FormScreen shows its fields', async () => {
  await render(
    <FormScreen>
      <Text>field</Text>
    </FormScreen>,
  );
  expect(screen.getByText('field')).toBeTruthy();
});

describe('goToField', () => {
  const field = {
    focus: jest.fn(),
    measureLayout: jest.fn((_to, done) => done(0, 300, 100, 48)),
  };
  const scroll = { getInnerViewRef: () => ({}), scrollTo: jest.fn() };
  beforeEach(() => jest.clearAllMocks());

  it.each([
    [false, true],
    [true, false],
  ])('focuses a text input and scrolls to it (Reduce Motion %s)', async (reduce, animated) => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduce);
    goToField(scroll as never, field as never, true);
    expect(field.focus).toHaveBeenCalled();
    await waitFor(() => expect(scroll.scrollTo).toHaveBeenCalledWith({ y: 236, animated }));
  });

  it.each([
    ['android', 'viewHoverEnter'],
    ['ios', 'focus'],
  ] as const)('moves screen-reader focus to a button on %s', async (platform, event) => {
    Platform.OS = platform;
    const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockReturnValue();
    goToField(scroll as never, field as never, false);
    // Scrolled into view first, without animation; the focus follows on the next frame.
    expect(scroll.scrollTo).toHaveBeenCalledWith({ y: 236, animated: false });
    expect(send).not.toHaveBeenCalled();
    await waitFor(() => expect(send).toHaveBeenCalledWith(field, event));
    expect(field.focus).not.toHaveBeenCalled();
  });
});
