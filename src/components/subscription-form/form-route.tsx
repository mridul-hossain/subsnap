import { router, Stack } from 'expo-router';
import { useEffect, useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Platform } from 'react-native';

import { SubscriptionForm } from '@/components/subscription-form/subscription-form';
import type { FormValues } from '@/domain/subscription-form';
import { useSubscriptionSaved } from '@/hooks/use-subscription-saved';
import { listCatalogServices, listServicePlans, refreshCatalogAtLaunch } from '@/state/db/catalog';
import { getLocalDb, type LocalDb } from '@/state/db/client';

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

/** iOS only: Android has the header's back arrow and the system back. */
export function CloseButton() {
  const { t } = useTranslation();
  if (Platform.OS !== 'ios') return null;
  return (
    <Stack.Toolbar placement="left">
      <Stack.Toolbar.Button
        icon="xmark"
        accessibilityLabel={t('common.close')}
        onPress={() => router.back()}
      />
    </Stack.Toolbar>
  );
}

type Props = Pick<
  ComponentProps<typeof SubscriptionForm>,
  'initialValues' | 'original' | 'region'
> & {
  /** Writes the valid values to the local database. A throw means that nothing was saved. */
  write: (values: FormValues) => void;
  /** What a save did, for the text on the Subscriptions tab. */
  saved: 'added' | 'changed';
};

/** The add and edit screens: the form with the local catalog; a save goes back to Subscriptions and says so. */
export function SubscriptionFormRoute({ write, saved, region, ...form }: Props) {
  const { t } = useTranslation();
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
    write(values);
    // Saved. A throw from here on would read as a failed save, and a retry would write again.
    for (const step of [
      () => useSubscriptionSaved.setState(saved),
      () => AccessibilityInfo.announceForAccessibility(t(`screens.subscriptions.${saved}`)),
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
      <CloseButton />
      <SubscriptionForm
        {...form}
        services={catalog.services}
        plansFor={catalog.plansFor}
        region={region}
        onSave={save}
      />
    </>
  );
}
