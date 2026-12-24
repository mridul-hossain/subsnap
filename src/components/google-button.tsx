import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text } from 'react-native';

import { GoogleButtonSize, MinTouchTarget, Opacity, Radius, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';

const logos = {
  light: require('../../assets/images/google-g-light.png'),
  dark: require('../../assets/images/google-g-dark.png'),
};

type Props = { label: string; onPress: () => void; busy?: boolean };

/**
 * "Continue with Google" pill in Google's light/dark button theme (branding guidelines), sized like PillButton.
 * Our own view, so it follows the app language and runtime light/dark changes (the native button did neither).
 */
export function GoogleButton({ label, onPress, busy = false }: Props) {
  const theme = useTheme();
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: busy, busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: theme.googleButtonFill, borderColor: theme.googleButtonBorder },
        // Google's guidelines require 38 % when disabled: a deliberate exception to PillButton's no-opacity rule.
        (busy || pressed) && { opacity: busy ? Opacity.disabled : Opacity.pressed },
      ]}>
      {/* Official G, unaltered; its PNG background matches the fill. Decorative: the label says Google. */}
      <Image
        source={logos[scheme]}
        style={styles.logo}
        accessible={false}
        importantForAccessibility="no"
      />
      <Text style={[styles.label, { color: theme.googleButtonText }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: MinTouchTarget,
    borderRadius: Radius.pill,
    borderWidth: GoogleButtonSize.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: GoogleButtonSize.logoGap,
    paddingStart: GoogleButtonSize.paddingStart,
    paddingEnd: GoogleButtonSize.paddingEnd,
    paddingVertical: Spacing.two,
  },
  logo: { width: GoogleButtonSize.logo, height: GoogleButtonSize.logo },
  // Wraps instead of clipping at large font scales; the pill grows from its minimum height.
  label: {
    flexShrink: 1,
    fontSize: GoogleButtonSize.fontSize,
    lineHeight: GoogleButtonSize.lineHeight,
    fontWeight: GoogleButtonSize.fontWeight,
    textAlign: 'center',
  },
});
