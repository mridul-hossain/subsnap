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

/** Visible label above a form control, and its error below. */
export function Field({ label, error, group = false, children }: Props) {
  const theme = useTheme();
  // The error's live region is Android-only; VoiceOver needs an explicit announcement.
  useEffect(() => {
    if (error && Platform.OS === 'ios')
      AccessibilityInfo.announceForAccessibilityWithOptions(error, { queue: true });
  }, [error]);
  return (
    <View>
      <Text
        accessibilityElementsHidden={!group}
        importantForAccessibility={group ? 'auto' : 'no'}
        style={[styles.label, { color: theme.text }]}>
        {label}
      </Text>
      {children}
      {/* Always mounted: Android stays silent when a live region appears together with its text. */}
      <View collapsable={false} accessibilityLiveRegion="polite">
        {error ? (
          <Text
            accessibilityRole="alert"
            style={[formStyles.text, styles.error, { color: theme.danger }]}>
            {error}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 17, fontWeight: '600', marginBottom: Spacing.two },
  error: { marginTop: Spacing.two },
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
