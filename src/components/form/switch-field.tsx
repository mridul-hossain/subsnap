import { Platform, Pressable, Switch, Text, View } from 'react-native';

import { formStyles } from '@/components/form/field';
import type { ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = { label: string; value: boolean; onChange: (value: boolean) => void };

/**
 * Theme tokens for the native switch. Android's thumb is taller than its track, so it must stand out from the field
 * as well: a strong thumb on a pale track. The iOS thumb lies inside the track, which carries the state colour (HIG).
 */
export const switchColors = (
  os: typeof Platform.OS,
  on: boolean,
): { thumb: ThemeColor; track: ThemeColor } => {
  const state = on ? 'tint' : 'textSecondary';
  return os === 'android'
    ? { thumb: state, track: 'separator' }
    : { thumb: 'surface', track: state };
};

/** On/off row. The whole row is the touch target and one screen-reader stop; the native switch only shows state. */
export function SwitchField({ label, value, onChange }: Props) {
  const theme = useTheme();
  const { thumb, track } = switchColors(Platform.OS, value);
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
          thumbColor={theme[thumb]}
          trackColor={{ true: theme[track], false: theme[track] }}
          ios_backgroundColor={theme[track]}
        />
      </View>
    </Pressable>
  );
}
