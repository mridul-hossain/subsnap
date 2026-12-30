import type { TFunction } from 'i18next';

import { MAX_CYCLE_DAYS } from '@/domain/billing';

/** The translated text for a form error code. Anything else (e.g. zod's own English) gets a generic text. */
export const errorText = (t: TFunction, code: string | undefined): string | undefined =>
  code === undefined
    ? undefined
    : t(`subscriptionForm.errors.${code}`, {
        maxDays: MAX_CYCLE_DAYS,
        defaultValue: t('subscriptionForm.errors.unknown'),
      });
