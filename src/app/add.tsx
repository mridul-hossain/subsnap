import { router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Platform } from 'react-native';

import { deviceRegion } from '@/components/subscription-form/device';
import { SubscriptionForm } from '@/components/subscription-form/subscription-form';
import { emptyFormValues, toCreateInput, type FormValues } from '@/domain/subscription-form';
import { useSubscriptionAdded } from '@/hooks/use-subscription-added';
import { listCatalogServices, listServicePlans, refreshCatalogAtLaunch } from '@/state/db/catalog';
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

/** Services and their plans, read together: a new object makes the form read the plans again too. */
const loadCatalog = (region: 'CA' | 'US') => ({
  services: readCatalog(listCatalogServices),
  plansFor: (serviceId: string) => readCatalog((db) => listServicePlans(db, serviceId, region)),
});

export default function AddScreen() {
  const { t } = useTranslation();
  const [region] = useState(deviceRegion);
  const [catalog, setCatalog] = useState(() => loadCatalog(region));
  // The launch refresh may still be running, e.g. on the first start. Shared, and it never rejects.
  useEffect(() => {
    let mounted = true;
    void refreshCatalogAtLaunch().then(() => {
      if (mounted) setCatalog(loadCatalog(region));
    });
    return () => {
      mounted = false;
    };
  }, [region]);

  const save = (values: FormValues) => {
    createSubscription(getLocalDb(), toCreateInput(values));
    // Saved. A throw from here on would read as a failed save, and a retry would add a second row.
    for (const step of [
      () => useSubscriptionAdded.setState(true),
      () => AccessibilityInfo.announceForAccessibility(t('screens.subscriptions.added')),
      () => router.dismissTo('/subscriptions'),
    ]) {
      try {
        step();
      } catch {
        // The other steps still run.
      }
    }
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
        services={catalog.services}
        plansFor={catalog.plansFor}
        region={region}
        onSave={save}
      />
    </>
  );
}
