import { Pressable, Switch, Text, View } from 'react-native';

import { formStyles } from '@/components/form/field';
import { useTheme } from '@/hooks/use-theme';

type Props = { label: string; value: boolean; onChange: (value: boolean) => void };

/** On/off row. The whole row is the touch target and one screen-reader stop; the native switch only shows state. */
export function SwitchField({ label, value, onChange }: Props) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      style={[
        formStyles.box,
        formStyles.row,
        { backgroundColor: theme.backgroundElement, borderColor: theme.textSecondary },
      ]}>
      <Text style={[formStyles.text, { color: theme.text }]}>{label}</Text>
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants">
        <Switch
          value={value}
          thumbColor={theme.surface}
          trackColor={{ true: theme.tint, false: theme.textSecondary }}
          ios_backgroundColor={theme.textSecondary}
        />
      </View>
    </Pressable>
  );
}
