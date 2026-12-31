import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { PillButton } from '@/components/pill-button';
import { BodyText, GlassCard, TabScreen } from '@/components/tab-screen';

export default function SubscriptionsScreen() {
  const { t } = useTranslation();
  return (
    <TabScreen title={t('tabs.subscriptions')}>
      <GlassCard>
        <BodyText>{t('screens.subscriptions.empty')}</BodyText>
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
