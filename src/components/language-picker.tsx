import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { GlassCard } from '@/components/tab-screen';
import { MinTouchTarget, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { getLanguageChoice, setLanguage, SUPPORTED_LOCALES, type LanguageChoice } from '@/i18n';

const CHOICES: readonly LanguageChoice[] = ['system', ...SUPPORTED_LOCALES];

/** Settings language list: iOS-style checkmark rows announced as a radio group. */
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
      <View accessibilityRole="radiogroup" accessibilityLabel={title}>
        {CHOICES.map((c, i) => {
          const checked = c === choice;
          return (
            <Pressable
              key={c}
              accessibilityRole="radio"
              accessibilityLabel={label(c)}
              accessibilityState={{ checked }}
              onPress={() => {
                setChoice(c);
                void setLanguage(c);
              }}
              style={[
                styles.row,
                i > 0 && {
                  borderTopColor: theme.separator,
                  borderTopWidth: StyleSheet.hairlineWidth,
                },
              ]}>
              <Text style={[styles.label, { color: theme.text }]}>{label(c)}</Text>
              {checked && (
                <Text
                  accessibilityElementsHidden
                  importantForAccessibility="no"
                  style={[styles.label, { color: theme.tint }]}>
                  ✓
                </Text>
              )}
            </Pressable>
          );
        })}
      </View>
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 17, fontWeight: '600' },
  row: {
    minHeight: MinTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  label: { fontSize: 17, flexShrink: 1 },
});
