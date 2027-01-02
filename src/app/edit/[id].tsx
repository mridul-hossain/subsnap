import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { PillButton } from '@/components/pill-button';
import { deviceDecimalMark, deviceRegion } from '@/components/subscription-form/device';
import { CloseButton, SubscriptionFormRoute } from '@/components/subscription-form/form-route';
import { FormScreen } from '@/components/subscription-form/form-screen';
import { BodyText, GlassCard } from '@/components/tab-screen';
import { toFormValues, toSubscriptionInput } from '@/domain/subscription-form';
import { useSubscriptionSaved } from '@/hooks/use-subscription-saved';
import { getLocalDb } from '@/state/db/client';
import { getSubscription, updateSubscription } from '@/state/db/subscriptions';

const UUID = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/;

/** The stored row, or undefined for a malformed, unknown or deleted id and for a database that does not open. */
const load = (id: unknown) => {
  if (typeof id !== 'string' || !UUID.test(id)) return undefined;
  try {
    return getSubscription(getLocalDb(), id);
  } catch {
    return undefined;
  }
};

export default function EditScreen() {
  // Only the id counts: nothing else in a link may fill in or change anything.
  const { id } = useLocalSearchParams<{ id: string | string[] }>();
  // Keyed: a link to another subscription must not keep this one's values.
  return <EditSubscription key={String(id)} id={id} />;
}

function EditSubscription({ id }: { id: unknown }) {
  const { t } = useTranslation();
  const [region] = useState(deviceRegion);
  const [row] = useState(() => load(id));
  const [initialValues] = useState(() => row && toFormValues(row, deviceDecimalMark()));
  if (!row || !initialValues)
    return (
      <>
        <CloseButton />
        <FormScreen>
          <GlassCard>
            <BodyText>{t('screens.subscriptions.notFound')}</BodyText>
            <PillButton
              filled
              label={t('screens.subscriptions.goTo')}
              onPress={() => {
                router.dismissTo('/subscriptions');
                useSubscriptionSaved.setState(null); // no old "Changes saved." there
              }}
            />
          </GlassCard>
        </FormScreen>
      </>
    );
  return (
    <SubscriptionFormRoute
      initialValues={initialValues}
      original={row}
      region={region}
      write={(values) => {
        // Undefined when the row was deleted while the form was open.
        if (!updateSubscription(getLocalDb(), row.id, toSubscriptionInput(values)))
          throw new Error('Nothing was updated');
      }}
      saved="changed"
    />
  );
}
