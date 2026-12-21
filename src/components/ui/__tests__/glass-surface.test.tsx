import { render, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';

import { GlassSurface } from '@/components/ui/glass-surface';
import { Colors } from '@/constants/theme';

let mockNativeGlass = false;
jest.mock('expo-glass-effect', () => {
  const { View } = jest.requireActual('react-native');
  return {
    GlassView: (props: object) => <View {...props} testID="native-glass" />,
    isGlassEffectAPIAvailable: () => mockNativeGlass,
  };
});

const reduceTransparency = (on: boolean) =>
  jest.spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled').mockResolvedValue(on);

const background = () =>
  StyleSheet.flatten(screen.getByTestId('surface').props.style).backgroundColor;

afterEach(() => jest.restoreAllMocks());

it('uses native glass when the platform supports it', async () => {
  mockNativeGlass = true;
  reduceTransparency(false);
  await render(<GlassSurface testID="surface" />);
  await waitFor(() => expect(screen.getByTestId('native-glass')).toBeTruthy());
});

it('falls back to the frosted fill without native glass', async () => {
  mockNativeGlass = false;
  reduceTransparency(false);
  await render(<GlassSurface testID="surface" />);
  await waitFor(() => expect(background()).toBe(Colors.light.glassFill));
});

it('turns solid when Reduce Transparency is on, even with native glass', async () => {
  mockNativeGlass = true;
  reduceTransparency(true);
  await render(<GlassSurface testID="surface" />);
  await waitFor(() => expect(background()).toBe(Colors.light.surface));
  expect(screen.queryByTestId('native-glass')).toBeNull();
});
