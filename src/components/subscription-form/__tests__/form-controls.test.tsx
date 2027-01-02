import { fireEvent, render, screen } from '@testing-library/react-native';
import { createRef } from 'react';
import { useForm } from 'react-hook-form';
import type { ScrollViewInstance } from 'react-native';

import { DateControl, NumberControl } from '@/components/subscription-form/form-controls';
import { PlanPicker, type FormPlan } from '@/components/subscription-form/plan-picker';
import { emptyFormValues, type FormValues } from '@/domain/subscription-form';
import i18n, { initI18n } from '@/i18n';

jest.mock('@expo/ui/community/datetime-picker', () => ({ DateTimePicker: () => null }));
jest.mock('expo-router/react-navigation', () => ({ useHeaderHeight: () => 56 }));

beforeAll(() => initI18n('en-CA'));
afterEach(() => i18n.changeLanguage('en-CA'));

const scroll = createRef<ScrollViewInstance>();
function Controls() {
  const { control } = useForm<FormValues>({ defaultValues: emptyFormValues('CAD') });
  const common = { control, scroll };
  return (
    <>
      <NumberControl {...common} name="price" suffix="CAD" />
      <NumberControl {...common} name="cycleDays" error="Wrong" />
      <DateControl {...common} name="nextRenewal" />
      <DateControl {...common} name="trialEnds" />
    </>
  );
}

it('number controls open a number pad, limit the length and keep what is typed', async () => {
  await render(<Controls />);
  const price = screen.getByLabelText('Price, CAD');
  expect(price).toHaveProp('keyboardType', 'decimal-pad');
  expect(price).toHaveProp('maxLength', 32);
  expect(price).toHaveProp('importantForAutofill', 'no');
  await fireEvent.changeText(price, '9.99');
  expect(screen.getByLabelText('Price, CAD')).toHaveProp('value', '9.99');
  const days = screen.getByLabelText('Days between payments, Wrong');
  expect(days).toHaveProp('keyboardType', 'number-pad');
  expect(screen.getByRole('button', { name: 'Next renewal, Choose a date' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Trial ends, Choose a date' })).toBeTruthy();
});

const plan: FormPlan = {
  id: 'm',
  name: 'Basic',
  currency: 'CAD',
  cycle: 'monthly',
  amountCents: null,
};
const choice = { planId: null, currency: 'CAD', cycle: 'monthly' } as const;
const plans = [plan, { ...plan, id: 'y', cycle: 'yearly' as const }];

it('PlanPicker tells monthly and yearly apart, and offers no plan', async () => {
  const onChange = jest.fn();
  await render(<PlanPicker plans={plans} {...choice} onChange={onChange} />);
  expect(
    screen.getByRole('radio', { name: 'Not sure or another plan', checked: true }),
  ).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: 'Basic, Every year' }));
  expect(onChange).toHaveBeenLastCalledWith(plans[1]);
  const yearly = { ...choice, planId: 'y', cycle: 'yearly' } as const;
  await screen.rerender(<PlanPicker plans={plans} {...yearly} onChange={onChange} />);
  await fireEvent.press(screen.getByRole('radio', { name: 'Not sure or another plan' }));
  expect(onChange).toHaveBeenLastCalledWith(undefined);
});

it('PlanPicker is hidden without plans, and speaks French', async () => {
  await render(<PlanPicker plans={[]} {...choice} onChange={jest.fn()} />);
  expect(screen.queryByRole('radio')).toBeNull();
  await i18n.changeLanguage('fr-CA');
  await screen.rerender(<PlanPicker plans={plans} {...choice} planId="m" onChange={jest.fn()} />);
  expect(screen.getByRole('radio', { name: 'Basic, Chaque mois', checked: true })).toBeTruthy();
});
