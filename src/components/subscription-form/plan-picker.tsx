import { useTranslation } from 'react-i18next';

import { ChoiceField } from '@/components/form/choice-field';
import type { Currency } from '@/domain/money';

export type FormPlan = {
  id: string;
  name: string;
  currency: Currency;
  cycle: 'monthly' | 'yearly';
  /** Null until the price is verified. */
  amountCents: number | null;
};

type Props = {
  plans: readonly FormPlan[];
  planId: string | null;
  /** Undefined: not sure, or a plan that is not listed. */
  onChange: (plan: FormPlan | undefined) => void;
  error?: string;
};

const NO_PLAN = '';

/** Plans of the picked service; nothing while it has none. */
export function PlanPicker({ plans, planId, onChange, error }: Props) {
  const { t } = useTranslation();
  if (!plans.length) return null;
  return (
    <ChoiceField
      label={t('subscriptionForm.plan')}
      options={[
        // The cycle tells apart the monthly and yearly versions of a plan.
        ...plans.map((p) => ({
          value: p.id,
          label: `${p.name}, ${t(`subscriptionForm.cycles.${p.cycle}`)}`,
        })),
        { value: NO_PLAN, label: t('subscriptionForm.otherPlan') },
      ]}
      value={planId ?? NO_PLAN}
      onChange={(id) => onChange(plans.find((p) => p.id === id))}
      error={error}
    />
  );
}
