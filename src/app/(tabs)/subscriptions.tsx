import { useTranslation } from 'react-i18next';

import { BodyText, GlassCard, TabScreen } from '@/components/tab-screen';

export default function SubscriptionsScreen() {
  const { t } = useTranslation();
  return (
    <TabScreen title={t('tabs.subscriptions')}>
      <GlassCard>
        <BodyText>{t('screens.subscriptions.empty')}</BodyText>
      </GlassCard>
    </TabScreen>
  );
}
