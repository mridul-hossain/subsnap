import { router, Stack } from 'expo-router';
import { useEffect, useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Platform } from 'react-native';

import { SubscriptionForm } from '@/components/subscription-form/subscription-form';
import type { FormValues } from '@/domain/subscription-form';
import { useSubscriptionSaved } from '@/hooks/use-subscription-saved';
import { listCatalogServices, listServicePlans, refreshCatalogAtLaunch } from '@/state/db/catalog';
import { getLocalDb, type LocalDb } from '@/state/db/client';

/**
 * Reads services and their plans together: a new object makes the form read the plans again too. A failed read returns
 * what was read before, since an empty list means "removed" to the form. Without any readable catalog the form still
 * takes a custom name.
 */
const catalogLoader = (region: 'CA' | 'US') => {
  const last = new Map<string, unknown[]>();
  const read = <T,>(key: string, query: (db: LocalDb) => T[]): T[] => {
    try {
      last.set(key, query(getLocalDb()));
    } catch {
      // Keeps the last rows.
    }
    return (last.get(key) ?? []) as T[];
  };
  return () => ({
    services: read('services', listCatalogServices),
    plansFor: (serviceId: string) =>
      read(`plans:${serviceId}`, (db) => listServicePlans(db, serviceId, region)),
  });
};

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
  const [loadCatalog] = useState(() => catalogLoader(region)); // the screens never change the region
  const [catalog, setCatalog] = useState(loadCatalog);
  // The launch refresh may still be running, e.g. on the first start. Shared, and it never rejects.
  useEffect(() => {
    let mounted = true;
    void refreshCatalogAtLaunch().then(() => {
      if (mounted) setCatalog(loadCatalog());
    });
    return () => {
      mounted = false;
    };
  }, [loadCatalog]);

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
