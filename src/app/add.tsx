import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Platform } from 'react-native';

import { deviceRegion } from '@/components/subscription-form/device';
import { SubscriptionForm } from '@/components/subscription-form/subscription-form';
import { emptyFormValues, toCreateInput, type FormValues } from '@/domain/subscription-form';
import { listCatalogServices, listServicePlans } from '@/state/db/catalog';
import { getLocalDb, type LocalDb } from '@/state/db/client';
import { createSubscription } from '@/state/db/subscriptions';

/** Without a readable catalog the form still takes a custom name. */
const readCatalog = <T,>(read: (db: LocalDb) => T[]): T[] => {
  try {
    return read(getLocalDb());
  } catch {
    return [];
  }
};

export default function AddScreen() {
  const { t } = useTranslation();
  const [region] = useState(deviceRegion);
  const [services] = useState(() => readCatalog(listCatalogServices));

  const save = (values: FormValues) => {
    createSubscription(getLocalDb(), toCreateInput(values));
    AccessibilityInfo.announceForAccessibility(t('screens.subscriptions.added'));
    router.dismissTo('/subscriptions');
  };

  return (
    <>
      {/* Android has the header's back arrow and the system back. */}
      {Platform.OS === 'ios' && (
        <Stack.Toolbar placement="left">
          <Stack.Toolbar.Button
            icon="xmark"
            accessibilityLabel={t('common.close')}
            onPress={() => router.back()}
          />
        </Stack.Toolbar>
      )}
      <SubscriptionForm
        initialValues={emptyFormValues(region === 'US' ? 'USD' : 'CAD')}
        services={services}
        plansFor={(id) => readCatalog((db) => listServicePlans(db, id, region))}
        region={region}
        onSave={save}
      />
    </>
  );
}
