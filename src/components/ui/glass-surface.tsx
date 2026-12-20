import { GlassView, isGlassEffectAPIAvailable } from 'expo-glass-effect';
import { StyleSheet, View, type ViewProps } from 'react-native';

import { Radius } from '@/constants/theme';
import { useReduceTransparency } from '@/hooks/use-reduce-transparency';
import { useTheme } from '@/hooks/use-theme';

/**
 * Controls-layer surface (ADR-014): native Liquid Glass on iOS 26+, a frosted token fill elsewhere,
 * and a solid surface when Reduce Transparency is on. Never use it behind content such as amounts.
 */
export function GlassSurface({ style, ...rest }: ViewProps) {
  const theme = useTheme();
  const reduceTransparency = useReduceTransparency();

  if (!reduceTransparency && isGlassEffectAPIAvailable()) {
    return <GlassView style={[styles.base, style]} {...rest} />;
  }

  const fill = reduceTransparency
    ? { backgroundColor: theme.surface }
    : {
        backgroundColor: theme.glassFill,
        borderColor: theme.glassBorder,
        borderWidth: StyleSheet.hairlineWidth,
      };

  return <View style={[styles.base, fill, style]} {...rest} />;
}

const styles = StyleSheet.create({
  base: { borderRadius: Radius.large, overflow: 'hidden' },
});
