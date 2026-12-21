import { useTranslation } from 'react-i18next';

import { BodyText, TabScreen } from '@/components/tab-screen';

export default function SavingsScreen() {
  const { t } = useTranslation();
  return (
    <TabScreen title={t('tabs.savings')}>
      <BodyText>{t('screens.savings.empty')}</BodyText>
    </TabScreen>
  );
}
