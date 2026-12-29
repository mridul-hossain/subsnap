import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text } from 'react-native';

import { ChoiceRows } from '@/components/form/choice-field';
import { GlassCard } from '@/components/tab-screen';
import { useTheme } from '@/hooks/use-theme';
import { getLanguageChoice, setLanguage, SUPPORTED_LOCALES, type LanguageChoice } from '@/i18n';

const CHOICES: readonly LanguageChoice[] = ['system', ...SUPPORTED_LOCALES];

/** Settings language list. */
export function LanguagePicker() {
  const { t } = useTranslation();
  const theme = useTheme();
  const [choice, setChoice] = useState(getLanguageChoice);
  const title = t('screens.settings.language');
  const label = (c: LanguageChoice) =>
    c === 'system'
      ? t('screens.settings.languageSystem')
      : t(`screens.settings.languageNames.${c}`);

  return (
    <GlassCard>
      <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
        {title}
      </Text>
      <ChoiceRows
        label={title}
        options={CHOICES.map((c) => ({ value: c, label: label(c) }))}
        value={choice}
        onChange={(c) => {
          setChoice(c);
          void setLanguage(c);
        }}
      />
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 17, fontWeight: '600' },
});
