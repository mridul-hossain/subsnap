/**
 * Design tokens (ADR-014). Screens take every colour, radius and spacing value from here.
 * Text colours must keep WCAG 2.2 AA contrast on every opaque surface: src/constants/__tests__/theme.test.ts.
 * Glass is for the controls layer only; content sits on `surface` or `groupedBackground`.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#000000',
    textSecondary: '#60646C',
    background: '#FFFFFF',
    backgroundElement: '#F0F0F3',
    backgroundSelected: '#E0E1E6',
    groupedBackground: '#F2F2F7',
    surface: '#FFFFFF',
    separator: '#C6C6C8',
    tint: '#0062CC',
    onTint: '#FFFFFF',
    danger: '#C4271F',
    success: '#1E7A3C',
    warning: '#8F5400',
    // Frosted fallback where native glass is unavailable (Android, iOS < 26). Reduce Transparency uses `surface`.
    glassFill: 'rgba(255,255,255,0.78)',
    glassBorder: 'rgba(0,0,0,0.08)',
    // Destructive confirmation: soft badge behind the danger icon, and the dim behind modal sheets.
    dangerSoft: '#FDECEA',
    scrim: 'rgba(0,0,0,0.35)',
    // Google-mandated sign-in button colours (developers.google.com/identity/branding-guidelines): do not change.
    googleButtonFill: '#FFFFFF',
    googleButtonBorder: '#747775',
    googleButtonText: '#1F1F1F',
  },
  dark: {
    text: '#FFFFFF',
    textSecondary: '#B0B4BA',
    background: '#000000',
    backgroundElement: '#212225',
    backgroundSelected: '#2E3135',
    groupedBackground: '#000000',
    surface: '#1C1C1E',
    separator: '#38383A',
    tint: '#4DA3FF',
    onTint: '#000000',
    danger: '#FF6961',
    success: '#4CD07D',
    warning: '#FFB340',
    glassFill: 'rgba(28,28,30,0.78)',
    glassBorder: 'rgba(255,255,255,0.14)',
    dangerSoft: '#3A1D1C',
    scrim: 'rgba(0,0,0,0.6)',
    googleButtonFill: '#131314',
    googleButtonBorder: '#8E918F',
    googleButtonText: '#E3E3E3',
  },
} as const;

/**
 * App-owned backdrop behind glass layers (ADR-014). `stops` are listed so contrast tests can check text on glass
 * composited over every stop; keep them in sync with `gradient`.
 */
export const Backdrop = {
  light: {
    stops: ['#D9E4EE', '#E9EFF4', '#F6F8FA'],
    gradient: 'linear-gradient(180deg, #D9E4EE 0%, #E9EFF4 50%, #F6F8FA 100%)',
  },
  dark: {
    stops: ['#1A2633', '#111921', '#0A0E12'],
    gradient: 'linear-gradient(180deg, #1A2633 0%, #111921 50%, #0A0E12 100%)',
  },
} as const;

export const Radius = {
  small: 8,
  medium: 12,
  large: 20,
  pill: 999,
} as const;

/** Minimum touch target: Apple HIG 44 pt, Material 48 dp. */
export const MinTouchTarget = Platform.select({ android: 48, default: 44 });

/** Edge of a form control. Pair with `textSecondary`: at least 3:1 on every surface and backdrop stop. */
export const FieldBorderWidth = 1;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

/** Pressed feedback and Google's disabled look (38 % opacity per its branding guidelines; PillButton never dims). */
export const Opacity = { pressed: 0.85, disabled: 0.38 } as const;

/** Google sign-in button metrics from Google's branding guidelines (1 px border, logo 20, 12/10/12 spacing, 14/20 medium). */
export const GoogleButtonSize = {
  logo: 20,
  border: 1,
  paddingStart: 12,
  logoGap: 10,
  paddingEnd: 12,
  fontSize: 14,
  lineHeight: 20,
  fontWeight: '500',
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
