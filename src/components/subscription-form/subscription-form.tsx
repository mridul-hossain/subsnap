import { zodResolver } from '@hookform/resolvers/zod';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Controller, useForm, useFormState, useWatch, type FieldErrors } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type ScrollViewInstance } from 'react-native';

import { ChoiceField } from '@/components/form/choice-field';
import { StatusText } from '@/components/form/field';
import { SwitchField } from '@/components/form/switch-field';
import { PillButton } from '@/components/pill-button';
import { deviceDecimalMark, deviceToday } from '@/components/subscription-form/device';
import { errorText } from '@/components/subscription-form/error-text';
import {
  DateControl,
  focusable,
  NumberControl,
} from '@/components/subscription-form/form-controls';
import { FormScreen } from '@/components/subscription-form/form-screen';
import { PlanPicker, type FormPlan } from '@/components/subscription-form/plan-picker';
import { ServicePicker, type CatalogService } from '@/components/subscription-form/service-picker';
import { GlassCard } from '@/components/tab-screen';
import { Spacing } from '@/constants/theme';
import { formatMoney } from '@/domain/money';
import { makeSubscriptionSchema, toPriceText, type FormValues } from '@/domain/subscription-form';

type Props = {
  initialValues: FormValues;
  services: readonly CatalogService[];
  plansFor: (serviceId: string) => readonly FormPlan[];
  region: 'CA' | 'US';
  /** Stores the valid values and leaves the screen. If it throws or rejects, the form shows an error and stays as typed. */
  onSave: (values: FormValues) => void | Promise<void>;
};

const CURRENCIES = ['CAD', 'USD'] as const;
const CYCLES = ['weekly', 'monthly', 'quarterly', 'yearly', 'custom'] as const;
// Top to bottom on screen. The form library's own order is mount order, which puts fields shown later last.
const FOCUS_ORDER = ['customName', 'price', 'cycleDays', 'nextRenewal', 'trialEnds'] as const;

// A quick save closes the screen before this, so screen readers do not hear the button turn disabled and busy.
const BUSY_AFTER_MS = 500;

/** The add (and later edit) subscription form. */
export function SubscriptionForm(props: Props) {
  const { initialValues, services, plansFor, region, onSave } = props;
  const { t, i18n } = useTranslation();
  const scroll = useRef<ScrollViewInstance>(null);
  const { control, handleSubmit, setValue, getValues, setFocus } = useForm<FormValues>({
    defaultValues: initialValues,
    shouldFocusError: false,
    resolver: (...args) => zodResolver(makeSubscriptionSchema({ today: deviceToday() }))(...args),
  });
  const { errors, isSubmitted } = useFormState({ control });
  const values = useWatch({ control }) as FormValues; // complete: every field has a default
  const { serviceId } = values;
  // A database read, so not on every keystroke.
  const plans = useMemo(
    () => (serviceId === null ? [] : plansFor(serviceId)),
    [serviceId, plansFor],
  );
  const [saveFailed, setSaveFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false); // blocks a double tap; `busy` only shows a slow save
  const filledPrice = useRef<string | null>(null); // the price a plan filled in
  // What the last plan choice did to the fields below it: the plan that filled them, or what was cleared.
  const [planNote, setPlanNote] = useState<FormPlan | 'planCleared' | 'priceCleared' | null>(null);

  // A catalog refresh can remove the picked service or plan, or give the plan another currency or cycle. What the
  // form shows stays as if typed, the ids go. The plan note stays too: it says what the fields still show.
  const picked = services.find((s) => s.id === serviceId);
  const pickedName = useRef('');
  useLayoutEffect(() => {
    if (picked) pickedName.current = picked.name;
    const { planId, currency, cycle } = getValues();
    const fits = (p: FormPlan) => p.id === planId && p.currency === currency && p.cycle === cycle;
    if (serviceId !== null && !picked) {
      setValue('customName', pickedName.current, { shouldDirty: true });
      setValue('serviceId', null, { shouldDirty: true });
      setValue('planId', null, { shouldDirty: true });
    } else if (planId !== null && !plans.some(fits)) {
      setValue('planId', null, { shouldDirty: true });
    }
  }, [picked, serviceId, plans, getValues, setValue]);

  const error = (name: keyof FormValues) => errorText(t, errors[name]?.message);
  const bind = <K extends keyof FormValues>(name: K) => ({
    control,
    name,
    scroll,
    error: error(name),
  });
  const set = <K extends keyof FormValues>(name: K, value: FormValues[K]) =>
    setValue(name, value as never, { shouldDirty: true, shouldValidate: isSubmitted });

  const choosePlan = (plan?: FormPlan) => {
    const hadPlan = getValues('planId') !== null;
    const hadItsPrice = getValues('price') === filledPrice.current;
    set('planId', plan?.id ?? null);
    if (plan) {
      set('currency', plan.currency);
      set('cycle', plan.cycle);
    }
    const price =
      plan && plan.amountCents !== null ? toPriceText(plan.amountCents, deviceDecimalMark()) : '';
    // Without a new price, a typed one stays but the previous plan's goes.
    if (price || hadItsPrice) set('price', price);
    filledPrice.current = price || null;
    if (plan) setPlanNote(plan);
    else if (hadItsPrice) setPlanNote('priceCleared');
    else if (hadPlan) setPlanNote('planCleared');
    // Nothing cleared now: an earlier "cleared" is still true, "set to" may not be.
    else setPlanNote((note) => (typeof note === 'string' ? note : null));
  };
  // A plan has one currency and cycle: with another one it is no longer that plan, and its price is wrong. The price
  // is also wrong when a refresh already removed the plan.
  const change = (name: 'currency' | 'cycle', value: FormValues['currency' | 'cycle']) => {
    if (getValues(name) === value) return;
    choosePlan();
    set(name, value);
  };
  const chooseService = (serviceId: string | null, customName: string) => {
    if (serviceId !== getValues('serviceId')) {
      set('serviceId', serviceId);
      choosePlan();
    }
    set('customName', customName);
  };

  const planNoteText = () => {
    // The price error says enough. After a first Save an empty price gets one, but only a moment later.
    if (planNote === null || errors.price || (isSubmitted && !values.price)) return undefined;
    if (typeof planNote === 'string') return t(`subscriptionForm.${planNote}`);
    const { amountCents, currency, cycle } = planNote;
    return amountCents === null
      ? t(`subscriptionForm.planFilledNoPrice.${cycle}`, { currency })
      : t(`subscriptionForm.planFilled.${cycle}`, {
          price: formatMoney({ cents: amountCents, currency }, i18n.language),
        });
  };

  const focusFirstError = (found: FieldErrors<FormValues>) => {
    const first = FOCUS_ORDER.find((name) => found[name]);
    if (first) setFocus(first);
  };
  const submit = async () => {
    if (locked.current) return;
    locked.current = true;
    const slow = setTimeout(() => setBusy(true), BUSY_AFTER_MS);
    setSaveFailed(false);
    let saved = false;
    try {
      await handleSubmit(async (valid) => {
        await onSave(valid);
        saved = true;
      }, focusFirstError)();
    } catch {
      // Not logged: the error could hold what the user typed.
      setSaveFailed(true);
    } finally {
      clearTimeout(slow);
    }
    if (saved) return; // stays locked while the screen closes
    locked.current = false;
    setBusy(false);
  };

  return (
    <FormScreen ref={scroll}>
      <GlassCard>
        <View style={styles.fields}>
          <Controller
            control={control}
            name="customName"
            render={({ field }) => (
              <ServicePicker
                ref={(input) => field.ref(focusable(input, scroll, true))}
                services={services}
                region={region}
                serviceId={values.serviceId}
                customName={field.value}
                onPick={(id) => chooseService(id, '')}
                onType={(name) => chooseService(null, name)}
                error={error('customName') ?? error('serviceId')}
              />
            )}
          />
          <PlanPicker
            plans={plans}
            planId={values.planId}
            onChange={choosePlan}
            error={error('planId')}
          />
          <View>
            <NumberControl
              {...bind('price')}
              suffix={values.currency}
              onType={() => setPlanNote(null)}
            />
            <StatusText text={planNoteText()} />
          </View>
          <ChoiceField
            label={t('subscriptionForm.currency')}
            options={CURRENCIES.map((value) => ({
              value,
              label: t(`subscriptionForm.currencies.${value}`),
            }))}
            value={values.currency}
            onChange={(value) => change('currency', value)}
            error={error('currency')}
          />
          <ChoiceField
            label={t('subscriptionForm.cycle')}
            options={CYCLES.map((value) => ({
              value,
              label: t(`subscriptionForm.cycles.${value}`),
            }))}
            value={values.cycle}
            onChange={(value) => change('cycle', value)}
            error={error('cycle')}
          />
          {values.cycle === 'custom' && <NumberControl {...bind('cycleDays')} />}
          <DateControl {...bind('nextRenewal')} />
          <SwitchField
            label={t('subscriptionForm.isTrial')}
            value={values.isTrial}
            onChange={(value) => set('isTrial', value)}
          />
          {values.isTrial && <DateControl {...bind('trialEnds')} />}
          <View>
            <PillButton filled label={t('common.save')} busy={busy} onPress={submit} />
            <StatusText error text={saveFailed ? t('subscriptionForm.saveFailed') : undefined} />
          </View>
        </View>
      </GlassCard>
    </FormScreen>
  );
}

const styles = StyleSheet.create({ fields: { gap: Spacing.three } });
