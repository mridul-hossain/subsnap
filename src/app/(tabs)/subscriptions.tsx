import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { PillButton } from '@/components/pill-button';
import { BodyText, GlassCard, TabScreen } from '@/components/tab-screen';
import { useSubscriptionAdded } from '@/hooks/use-subscription-added';

export default function SubscriptionsScreen() {
  const { t } = useTranslation();
  const added = useSubscriptionAdded();
  return (
    <TabScreen title={t('tabs.subscriptions')}>
      <GlassCard>
        {/* Not a live region: the add screen already announces it. */}
        <BodyText>{t(`screens.subscriptions.${added ? 'added' : 'empty'}`)}</BodyText>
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
