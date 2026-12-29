import { fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Platform, StyleSheet } from 'react-native';

import { ChoiceField } from '@/components/form/choice-field';
import { SwitchField } from '@/components/form/switch-field';
import { TextField } from '@/components/form/text-field';
import { MinTouchTarget } from '@/constants/theme';

const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions');
const os = Platform.OS;
const noop = () => {};

beforeEach(() => announce.mockClear());
afterEach(() => {
  Platform.OS = os;
});

const minHeight = (element: { props: Record<string, unknown> }) =>
  StyleSheet.flatten(element.props.style as object as { minHeight?: number })?.minHeight;

const cycles = [
  { value: 'monthly', label: 'Mensuel' },
  { value: 'yearly', label: 'Annuel' },
] as const;

it('announces an error when it appears or changes, not on every keystroke or when it clears', async () => {
  const field = { label: 'Prix', onChangeText: noop };
  await render(<TextField {...field} value="" />);
  expect(announce).not.toHaveBeenCalled();
  await screen.rerender(<TextField {...field} value="" error="Entrez un prix" />);
  await screen.rerender(<TextField {...field} value="-" error="Entrez un prix" />);
  expect(announce).toHaveBeenCalledTimes(1);
  await screen.rerender(<TextField {...field} value="-1" error="Le prix est négatif" />);
  expect(announce).toHaveBeenLastCalledWith('Le prix est négatif', { queue: true });
  await screen.rerender(<TextField {...field} value="1" />);
  expect(announce).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByLabelText('Prix')).toBeTruthy();
});

it('on Android the live region speaks the error, without a second announcement', async () => {
  Platform.OS = 'android';
  const field = { label: 'Price', value: '', onChangeText: noop };
  const region = () => screen.root!.children.at(-1) as typeof screen.root;
  await render(<TextField {...field} />);
  const before = region();
  expect(before).toBeEmptyElement();
  expect(before!.props).toMatchObject({ accessibilityLiveRegion: 'polite', collapsable: false });
  await screen.rerender(<TextField {...field} error="Enter a price" />);
  expect(region()).toBe(before);
  expect(region()).toContainElement(screen.getByRole('alert'));
  expect(screen.getByRole('alert').props.accessibilityLiveRegion).toBeUndefined();
  expect(announce).not.toHaveBeenCalled();
});

it('the Android live region stays mounted while the error changes, clears and comes back', async () => {
  Platform.OS = 'android';
  const field = { label: 'Cycle', options: cycles, value: null, onChange: noop };
  await render(<ChoiceField {...field} error="Choose one" />);
  const region = () => screen.root!.children.at(-1) as typeof screen.root;
  const first = region();
  for (const error of ['Not available', undefined, 'Choose one', '']) {
    await screen.rerender(<ChoiceField {...field} error={error} />);
    expect(region()).toBe(first);
    if (error) expect(screen.getByRole('alert')).toHaveTextContent(error);
    else expect(region()).toBeEmptyElement();
    expect(screen.getByLabelText(error ? `Cycle, ${error}` : 'Cycle')).toBeTruthy();
  }
});

it('TextField turns autofill and autocorrect off unless the caller asks for them', async () => {
  const field = { label: 'Name', value: '', onChangeText: noop };
  await render(<TextField {...field} />);
  const off = { autoComplete: 'off', importantForAutofill: 'no', autoCorrect: false };
  expect(screen.getByLabelText('Name').props).toMatchObject(off);
  const on = { autoComplete: 'email', importantForAutofill: 'yes', autoCorrect: true } as const;
  await screen.rerender(<TextField {...field} {...on} />);
  expect(screen.getByLabelText('Name').props).toMatchObject(on);
});

it('TextField passes on its hint and disabled state, and hides the parts already in its name', async () => {
  const onChangeText = jest.fn();
  await render(
    <TextField
      label="Price"
      value="9.99"
      prefix="$"
      suffix="CAD"
      accessibilityHint="Before tax"
      editable={false}
      onChangeText={onChangeText}
    />,
  );
  const input = screen.getByLabelText('Price, $, CAD');
  expect(input.props.accessibilityHint).toBe('Before tax');
  expect(input).toBeDisabled();
  await fireEvent.changeText(input, '1');
  expect(onChangeText).not.toHaveBeenCalled();
  for (const text of ['Price', '$', 'CAD']) {
    expect(screen.queryByText(text)).toBeNull(); // hidden from screen readers
    expect(screen.getByText(text, { includeHiddenElements: true })).toBeTruthy();
  }
});

it('ChoiceField checks nothing without a value, then exactly the chosen option', async () => {
  const field = { label: 'Cycle', options: cycles, onChange: noop };
  await render(<ChoiceField {...field} value={null} />);
  expect(screen.getAllByRole('radio', { checked: false })).toHaveLength(2);
  expect(screen.getByText('Cycle')).toBeTruthy(); // iOS reads the visible label
  await screen.rerender(<ChoiceField {...field} value="yearly" error="Choisissez" />);
  expect(screen.getAllByRole('radio', { checked: true })).toHaveLength(1);
  expect(screen.getByRole('radio', { name: 'Annuel', checked: true })).toBeTruthy();
  expect(screen.getByRole('alert')).toHaveTextContent('Choisissez');
  expect(announce).toHaveBeenCalledWith('Choisissez', { queue: true });
});

it('SwitchField is one stop that turns off as well as on', async () => {
  const onChange = jest.fn();
  await render(<SwitchField label="Essai gratuit" value onChange={onChange} />);
  expect(screen.getAllByRole('switch')).toHaveLength(1); // the native switch is hidden
  await fireEvent.press(screen.getByRole('switch', { name: 'Essai gratuit', checked: true }));
  expect(onChange).toHaveBeenCalledWith(false);
});

it('every control is at least the minimum touch target high', async () => {
  await render(
    <>
      <TextField label="Price" value="" onChangeText={noop} />
      <ChoiceField label="Cycle" options={cycles} value={null} onChange={noop} />
      <SwitchField label="Trial" value={false} onChange={noop} />
    </>,
  );
  const controls = [
    screen.getByLabelText('Price'),
    ...screen.getAllByRole('radio'),
    screen.getByRole('switch'),
  ];
  expect(MinTouchTarget).toBeGreaterThanOrEqual(44);
  expect(controls.map(minHeight)).toEqual(controls.map(() => MinTouchTarget));
});
