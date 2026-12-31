import { useEffect, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, Text, View } from 'react-native';

import { FieldBorderWidth, MinTouchTarget, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  label: string;
  error?: string;
  /** Radio groups: screen readers read the visible label too, since iOS ignores a container's own label. */
  group?: boolean;
  children: ReactNode;
};

/** A control's spoken name: its label, any extras (currency, value) and the error, which ties the error to it. */
export const spokenName = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(', ');

/** Text that appears after an action, spoken by screen readers when it changes. */
export function StatusText({ text, error = false }: { text?: string; error?: boolean }) {
  const theme = useTheme();
  // The live region is Android-only; VoiceOver needs an explicit announcement.
  useEffect(() => {
    if (text && Platform.OS === 'ios')
      AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true });
  }, [text]);
  return (
    // Always mounted: Android stays silent when a live region appears together with its text.
    <View collapsable={false} accessibilityLiveRegion="polite">
      {text ? (
        <Text
          accessibilityRole={error ? 'alert' : undefined}
          style={[
            formStyles.text,
            styles.status,
            { color: error ? theme.danger : theme.textSecondary },
          ]}>
          {text}
        </Text>
      ) : null}
    </View>
  );
}

/** Visible label above a form control, and its error below. */
export function Field({ label, error, group = false, children }: Props) {
  const theme = useTheme();
  return (
    <View>
      <Text
        accessibilityElementsHidden={!group}
        importantForAccessibility={group ? 'auto' : 'no'}
        style={[styles.label, { color: theme.text }]}>
        {label}
      </Text>
      {children}
      <StatusText error text={error} />
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 17, fontWeight: '600', marginBottom: Spacing.two },
  status: { marginTop: Spacing.two },
});

/**
 * Shared by the form controls. Pair `box` with the opaque `backgroundElement` fill (ADR-014: denser for data entry)
 * and a `textSecondary` border.
 */
export const formStyles = StyleSheet.create({
  box: {
    borderRadius: Radius.medium,
    borderWidth: FieldBorderWidth,
    paddingHorizontal: Spacing.three,
  },
  row: {
    minHeight: MinTouchTarget,
    paddingVertical: Spacing.two,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  text: { fontSize: 17, flexShrink: 1 },
});
