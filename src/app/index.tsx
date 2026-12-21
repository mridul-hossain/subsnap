import { useTranslation } from 'react-i18next';

import { BodyText, TabScreen } from '@/components/tab-screen';

export default function HomeScreen() {
  const { t } = useTranslation();
  return (
    <TabScreen title={t('tabs.home')}>
      <BodyText>{t('screens.home.empty')}</BodyText>
    </TabScreen>
  );
}
