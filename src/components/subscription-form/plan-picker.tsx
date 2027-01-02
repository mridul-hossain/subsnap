import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ChoiceField } from '@/components/form/choice-field';
import type { Currency } from '@/domain/money';
import type { FormValues } from '@/domain/subscription-form';

export type FormPlan = {
  id: string;
  name: string;
  currency: Currency;
  cycle: 'monthly' | 'yearly';
  /** Null until the price is verified. */
  amountCents: number | null;
};

type Choice = Pick<FormValues, 'planId' | 'currency' | 'cycle'>;

type Props = Choice & {
  plans: readonly FormPlan[];
  /** Undefined: not sure, or a plan that is not listed. */
  onChange: (plan: FormPlan | undefined) => void;
  error?: string;
};

const NO_PLAN = '';
const CURRENT_PLAN = 'current plan'; // never a plan id: those have no spaces

/** The listed plan the form holds. The same id with another currency or cycle is not that plan. */
export const findPlan = (plans: readonly FormPlan[], { planId, currency, cycle }: Choice) =>
  plans.find((p) => p.id === planId && p.currency === currency && p.cycle === cycle);

/** Plans of the picked service (its key); nothing until it has one or a plan is stored. */
export function PlanPicker({ plans, onChange, error, ...choice }: Props) {
  const { t } = useTranslation();
  const { planId } = choice;
  // A stored plan that is not offered (any more): still shown as the choice, so it is not lost unseen.
  const unlisted = planId !== null && !findPlan(plans, choice);
  // Its own id while that is free, so the row stays the same one (and keeps focus) when a refresh lists the plan.
  const value = unlisted && plans.some((p) => p.id === planId) ? CURRENT_PLAN : (planId ?? NO_PLAN);
  // Once shown it stays: clearing or removing the only plan must not take the focused row away.
  const [shown, setShown] = useState(false);
  const hasPlans = plans.length > 0 || unlisted;
  if (hasPlans && !shown) setShown(true);
  if (!hasPlans && !shown) return null;
  return (
    <ChoiceField
      label={t('subscriptionForm.plan')}
      options={[
        ...(unlisted ? [{ value, label: t('subscriptionForm.currentPlan') }] : []),
        // The cycle tells apart the monthly and yearly versions of a plan.
        ...plans.map((p) => ({
          value: p.id,
          label: `${p.name}, ${t(`subscriptionForm.cycles.${p.cycle}`)}`,
        })),
        { value: NO_PLAN, label: t('subscriptionForm.otherPlan') },
      ]}
      value={value}
      onChange={(id) => {
        if (id === value) return; // also keeps a stored price that differs from the catalog's
        onChange(plans.find((p) => p.id === id));
      }}
      error={error}
    />
  );
}
