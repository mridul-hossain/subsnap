import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Field, formStyles, spokenName } from '@/components/form/field';
import { useTheme } from '@/hooks/use-theme';

type RowsProps<T extends string> = {
  /** The radio group's name. Without it the rows are plain buttons: a tap acts at once and nothing stays checked. */
  label?: string;
  options: readonly { value: T; label: string }[];
  value?: T | null;
  onChange: (value: T) => void;
};

/** iOS-style checkmark rows announced as a radio group, or as buttons. Labels wrap at large text sizes. */
export function ChoiceRows<T extends string>({ label, options, value, onChange }: RowsProps<T>) {
  const theme = useTheme();
  const radio = label !== undefined;
  return (
    <View accessibilityRole={radio ? 'radiogroup' : undefined} accessibilityLabel={label}>
      {options.map((option, i) => {
        const checked = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole={radio ? 'radio' : 'button'}
            accessibilityLabel={option.label}
            accessibilityState={radio ? { checked } : undefined}
            onPress={() => onChange(option.value)}
            style={[
              formStyles.row,
              i > 0 && {
                borderTopColor: theme.separator,
                borderTopWidth: StyleSheet.hairlineWidth,
              },
            ]}>
            <Text style={[formStyles.text, { color: theme.text }]}>{option.label}</Text>
            {checked && (
              <Text
                accessibilityElementsHidden
                importantForAccessibility="no"
                style={[formStyles.text, { color: theme.tint }]}>
                ✓
              </Text>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

/** Single choice from a short list. */
export function ChoiceField<T extends string>({
  error,
  ...rows
}: RowsProps<T> & { label: string; error?: string }) {
  const theme = useTheme();
  return (
    <Field group label={rows.label} error={error}>
      <View
        style={[
          formStyles.box,
          { backgroundColor: theme.backgroundElement, borderColor: theme.textSecondary },
        ]}>
        <ChoiceRows {...rows} label={spokenName(rows.label, error)} />
      </View>
    </Field>
  );
}
