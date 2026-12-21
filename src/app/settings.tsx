import Constants from 'expo-constants';
import { useTranslation } from 'react-i18next';

import { AccountCard } from '@/components/account-card';
import { LanguagePicker } from '@/components/language-picker';
import { BodyText, TabScreen } from '@/components/tab-screen';

export default function SettingsScreen() {
  const { t } = useTranslation();
  return (
    <TabScreen title={t('tabs.settings')}>
      <AccountCard />
      <LanguagePicker />
      <BodyText>
        {t('screens.settings.version', { version: Constants.expoConfig?.version ?? '–' })}
      </BodyText>
    </TabScreen>
  );
}
