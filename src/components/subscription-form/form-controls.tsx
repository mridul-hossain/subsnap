import type { RefObject } from 'react';
import { Controller, type Control } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { HostInstance, ScrollViewInstance } from 'react-native';

import { DateField } from '@/components/form/date-field';
import { TextField } from '@/components/form/text-field';
import { deviceToday } from '@/components/subscription-form/device';
import { goToField } from '@/components/subscription-form/form-screen';
import type { FormValues } from '@/domain/subscription-form';

type Scroll = RefObject<ScrollViewInstance | null>;
type Props<Name extends keyof FormValues> = {
  control: Control<FormValues>;
  name: Name;
  scroll: Scroll;
  error?: string;
};

/** What the form library's setFocus calls: it only needs an object with focus(). */
export const focusable = (field: HostInstance | null, scroll: Scroll, isInput: boolean) =>
  field && { focus: () => goToField(scroll.current, field, isInput) };

/** Price or day count, typed on a number pad. */
export function NumberControl({
  control,
  name,
  scroll,
  error,
  suffix,
  onType,
}: Props<'price' | 'cycleDays'> & { suffix?: string; onType?: () => void }) {
  const { t } = useTranslation();
  const price = name === 'price';
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <TextField
          ref={(input) => field.ref(focusable(input, scroll, true))}
          label={t(`subscriptionForm.${name}`)}
          value={field.value}
          onChangeText={(text) => {
            onType?.();
            field.onChange(text);
          }}
          keyboardType={price ? 'decimal-pad' : 'number-pad'}
          maxLength={price ? 32 : 4}
          suffix={suffix}
          error={error}
        />
      )}
    />
  );
}

export function DateControl({ control, name, scroll, error }: Props<'nextRenewal' | 'trialEnds'>) {
  const { t } = useTranslation();
  return (
    <Controller
      control={control}
      name={name}
      // The trial end is checked against the renewal, so its error follows both.
      rules={name === 'nextRenewal' ? { deps: ['trialEnds'] } : undefined}
      render={({ field }) => (
        <DateField
          ref={(button) => field.ref(focusable(button, scroll, false))}
          label={t(`subscriptionForm.${name}`)}
          placeholder={t('subscriptionForm.chooseDate')}
          value={field.value}
          onChange={field.onChange}
          confirmLabel={t('common.ok')}
          cancelLabel={t('common.cancel')}
          minimumDate={deviceToday()}
          error={error}
        />
      )}
    />
  );
}
