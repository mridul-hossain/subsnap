import { useTranslation } from 'react-i18next';
import { StyleSheet, Text } from 'react-native';

import { BodyText, GlassCard } from '@/components/tab-screen';
import { useTheme } from '@/hooks/use-theme';
import { useAccount } from '@/state/account';

/** Settings card showing the account mode. Sign-in actions join it in S1-6. */
export function AccountCard() {
  const { t } = useTranslation();
  const theme = useTheme();
  const mode = useAccount((s) => s.mode);
  return (
    <GlassCard>
      <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
        {t('screens.settings.account')}
      </Text>
      <BodyText>{t(`screens.settings.accountMode.${mode}`)}</BodyText>
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 17, fontWeight: '600' },
});
