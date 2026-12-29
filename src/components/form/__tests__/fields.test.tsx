import { fireEvent, render, screen } from '@testing-library/react-native';
import { createRef } from 'react';
import { AccessibilityInfo, type TextInputInstance } from 'react-native';

import { ChoiceField } from '@/components/form/choice-field';
import { SwitchField } from '@/components/form/switch-field';
import { TextField } from '@/components/form/text-field';

it('TextField names the input with its currency and error, and announces the error', async () => {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions');
  const onChangeText = jest.fn();
  const ref = createRef<TextInputInstance>();
  const field = { ref, label: 'Price', value: '', onChangeText, suffix: 'CAD' };
  await render(<TextField {...field} keyboardType="decimal-pad" />);
  await fireEvent.changeText(screen.getByLabelText('Price, CAD'), '9.99');
  expect(onChangeText).toHaveBeenCalledWith('9.99');
  expect(ref.current).toBeTruthy();

  await screen.rerender(<TextField {...field} error="Enter a price" />);
  expect(screen.getByLabelText('Price, CAD, Enter a price')).toBeTruthy();
  expect(screen.getByRole('alert')).toHaveTextContent('Enter a price');
  expect(announce).toHaveBeenCalledWith('Enter a price', { queue: true });
});

it('ChoiceField is a radio group with one checked option', async () => {
  const onChange = jest.fn();
  const options = [
    { value: 'CAD', label: 'Canadian dollar' },
    { value: 'USD', label: 'US dollar' },
  ] as const;
  await render(
    <ChoiceField label="Currency" options={options} value="CAD" onChange={onChange} error="Pick" />,
  );
  expect(screen.getByLabelText('Currency, Pick')).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'Canadian dollar', checked: true })).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: 'US dollar', checked: false }));
  expect(onChange).toHaveBeenCalledWith('USD');
});

it('SwitchField toggles from anywhere on its row', async () => {
  const onChange = jest.fn();
  await render(<SwitchField label="Free trial" value={false} onChange={onChange} />);
  await fireEvent.press(screen.getByRole('switch', { name: 'Free trial', checked: false }));
  expect(onChange).toHaveBeenCalledWith(true);
});
