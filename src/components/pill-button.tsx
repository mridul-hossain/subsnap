import type { Ref } from 'react';
import { Pressable, StyleSheet, Text, type HostInstance } from 'react-native';

import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  label: string;
  onPress: () => void;
  /** tint: main action · danger: destructive · neutral: cancel. */
  tone?: 'tint' | 'danger' | 'neutral';
  /** Filled pill; otherwise text only. */
  filled?: boolean;
  busy?: boolean;
  disabled?: boolean;
  /** For moving screen-reader focus back here (e.g. after a dialog closes). */
  ref?: Ref<HostInstance>;
};

/** Full-width pill button at the minimum touch target height. Disabled uses neutral tokens, never opacity. */
export function PillButton({ label, onPress, tone = 'tint', filled, busy, disabled, ref }: Props) {
  const theme = useTheme();
  const off = Boolean(busy || disabled);
  const toneColor = { tint: theme.tint, danger: theme.danger, neutral: theme.text }[tone];
  const fill = !filled
    ? undefined
    : off
      ? theme.backgroundSelected
      : tone === 'neutral'
        ? theme.backgroundElement
        : toneColor;
  const color = off ? theme.textSecondary : filled && tone !== 'neutral' ? theme.onTint : toneColor;
  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off, busy: Boolean(busy) }}
      disabled={off}
      onPress={onPress}
      style={[styles.button, fill !== undefined && { backgroundColor: fill }]}>
      <Text style={[styles.label, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: MinTouchTarget,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.three,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontSize: 17, fontWeight: '600', textAlign: 'center' },
});
