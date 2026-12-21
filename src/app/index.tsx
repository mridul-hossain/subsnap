import { useTranslation } from 'react-i18next';

import { BodyText, GlassCard, TabScreen } from '@/components/tab-screen';

export default function HomeScreen() {
  const { t } = useTranslation();
  return (
    <TabScreen title={t('tabs.home')}>
      <GlassCard>
        <BodyText>{t('screens.home.empty')}</BodyText>
      </GlassCard>
    </TabScreen>
  );
}
