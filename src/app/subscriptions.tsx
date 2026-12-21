import { useTranslation } from 'react-i18next';

import { BodyText, TabScreen } from '@/components/tab-screen';

export default function SubscriptionsScreen() {
  const { t } = useTranslation();
  return (
    <TabScreen title={t('tabs.subscriptions')}>
      <BodyText>{t('screens.subscriptions.empty')}</BodyText>
    </TabScreen>
  );
}
