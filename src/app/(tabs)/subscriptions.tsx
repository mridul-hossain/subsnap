import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { PillButton } from '@/components/pill-button';
import { BodyText, GlassCard, TabScreen } from '@/components/tab-screen';
import { useSubscriptionSaved } from '@/hooks/use-subscription-saved';

export default function SubscriptionsScreen() {
  const { t } = useTranslation();
  const saved = useSubscriptionSaved();
  return (
    <TabScreen title={t('tabs.subscriptions')}>
      <GlassCard>
        {/* Not a live region: the add and edit screens already announce it. */}
        <BodyText>{t(`screens.subscriptions.${saved ?? 'empty'}`)}</BodyText>
      </GlassCard>
      <PillButton
        filled
        label={t('screens.subscriptions.add')}
        // navigate, not push: a double tap must not open two forms.
        onPress={() => router.navigate('/add')}
      />
    </TabScreen>
  );
}
