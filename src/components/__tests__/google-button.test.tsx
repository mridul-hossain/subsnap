import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { GoogleButton } from '@/components/google-button';
import { Colors } from '@/constants/theme';

let mockScheme: 'light' | 'dark' = 'light';
jest.mock('@/hooks/use-color-scheme', () => ({ useColorScheme: () => mockScheme }));
// A host view, so the test can read which logo asset is shown.
jest.mock('expo-image', () => {
  const { createElement } = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  return {
    Image: (props: object) => createElement(View, { ...props, testID: 'logo' }),
  };
});
const logo = () => screen.getByTestId('logo').props.source;

const button = () => screen.getByRole('button', { name: 'Continue with Google' });
const flat = (node: { props: { style?: unknown } }): Record<string, unknown> =>
  StyleSheet.flatten(node.props.style as Parameters<typeof StyleSheet.flatten>[0]) ?? {};

it('is one button whose label is its visible text, and presses through', async () => {
  const onPress = jest.fn();
  await render(<GoogleButton label="Continue with Google" onPress={onPress} />);
  expect(screen.getByText('Continue with Google')).toBeTruthy();
  await fireEvent.press(button());
  expect(onPress).toHaveBeenCalledTimes(1);
  // The logo is decorative: screen readers skip it on both platforms.
  expect(screen.getByTestId('logo').props).toMatchObject({
    accessible: false,
    importantForAccessibility: 'no',
  });
});

it('follows a runtime light/dark change with Google colours and the matching logo', async () => {
  mockScheme = 'light';
  const { rerender } = await render(
    <GoogleButton label="Continue with Google" onPress={() => undefined} />,
  );
  expect(flat(button()).backgroundColor).toBe(Colors.light.googleButtonFill);
  expect(flat(screen.getByText('Continue with Google')).color).toBe(Colors.light.googleButtonText);
  expect(logo()).toBe(require('../../../assets/images/google-g-light.png'));
  expect(logo()).not.toBe(require('../../../assets/images/google-g-dark.png'));

  mockScheme = 'dark';
  await rerender(<GoogleButton label="Continue with Google" onPress={() => undefined} />);
  expect(button()).toBeTruthy();
  expect(flat(button()).backgroundColor).toBe(Colors.dark.googleButtonFill);
  expect(flat(button()).borderColor).toBe(Colors.dark.googleButtonBorder);
  expect(flat(screen.getByText('Continue with Google')).color).toBe(Colors.dark.googleButtonText);
  expect(logo()).toBe(require('../../../assets/images/google-g-dark.png'));
  mockScheme = 'light';
});

it('wraps a long label instead of truncating it (large font sizes)', async () => {
  await render(<GoogleButton label="Continuer avec Google" onPress={() => undefined} />);
  const text = screen.getByText('Continuer avec Google');
  expect(text.props.numberOfLines).toBeUndefined();
  expect(flat(text).flexShrink).toBe(1);
  // The pill grows with the text: a minimum height, never a fixed one.
  const pill = screen.getByRole('button', { name: 'Continuer avec Google' });
  expect(flat(pill).height).toBeUndefined();
  expect(flat(pill).minHeight).toBeGreaterThanOrEqual(44);
});

it('dims and ignores presses while busy', async () => {
  const onPress = jest.fn();
  await render(<GoogleButton label="Continue with Google" busy onPress={onPress} />);
  expect(button().props.accessibilityState).toEqual({ disabled: true, busy: true });
  expect(flat(button()).opacity).toBeLessThan(1);
  await fireEvent.press(button());
  expect(onPress).not.toHaveBeenCalled();
});
