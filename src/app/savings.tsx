import { useTranslation } from 'react-i18next';

import { BodyText, GlassCard, TabScreen } from '@/components/tab-screen';

export default function SavingsScreen() {
  const { t } = useTranslation();
  return (
    <TabScreen title={t('tabs.savings')}>
      <GlassCard>
        <BodyText>{t('screens.savings.empty')}</BodyText>
      </GlassCard>
    </TabScreen>
  );
}
