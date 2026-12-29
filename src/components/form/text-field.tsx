import type { Ref } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputInstance,
  type TextInputProps,
} from 'react-native';

import { Field, formStyles, spokenName } from '@/components/form/field';
import { MinTouchTarget } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = Omit<TextInputProps, 'style' | 'accessibilityLabel' | 'placeholderTextColor'> & {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  error?: string;
  /** Short text before or after the value, e.g. a currency. */
  prefix?: string;
  suffix?: string;
  /** For focusing the first invalid field. */
  ref?: Ref<TextInputInstance>;
};

export function TextField({ label, error, prefix, suffix, ref, ...input }: Props) {
  const theme = useTheme();
  // Read as part of the input's name instead of as a separate stop.
  const affix = (text?: string) =>
    text ? (
      <Text
        accessibilityElementsHidden
        importantForAccessibility="no"
        style={[formStyles.text, { color: theme.textSecondary }]}>
        {text}
      </Text>
    ) : null;
  return (
    <Field label={label} error={error}>
      <View
        style={[
          formStyles.box,
          formStyles.row,
          styles.box,
          { backgroundColor: theme.backgroundElement, borderColor: theme.textSecondary },
        ]}>
        {affix(prefix)}
        <TextInput
          autoComplete="off"
          importantForAutofill="no"
          autoCorrect={false}
          {...input}
          ref={ref}
          accessibilityLabel={spokenName(label, prefix, suffix, error)}
          placeholderTextColor={theme.textSecondary}
          style={[styles.input, { color: theme.text }]}
        />
        {affix(suffix)}
      </View>
    </Field>
  );
}

const styles = StyleSheet.create({
  // The input is a full touch target itself, so the row adds no height.
  box: { paddingVertical: 0 },
  input: { flex: 1, minHeight: MinTouchTarget, fontSize: 17 },
});
