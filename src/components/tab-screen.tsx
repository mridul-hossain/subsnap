import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GlassSurface } from '@/components/ui/glass-surface';
import { Backdrop, MaxContentWidth, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';

type Props = { title: string; children?: ReactNode };

/** Root layout for a tab: large title (announced as a header) over the app's gradient backdrop (ADR-014). */
export function TabScreen({ title, children }: Props) {
  const theme = useTheme();
  const backdrop = Backdrop[useColorScheme() === 'dark' ? 'dark' : 'light'];
  return (
    <SafeAreaView
      edges={['top']}
      style={[
        styles.fill,
        { backgroundColor: backdrop.stops[0], backgroundImage: backdrop.gradient },
      ]}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
          {title}
        </Text>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

/** Frosted content card floating over the backdrop. */
export function GlassCard({ children }: { children: ReactNode }) {
  return <GlassSurface style={styles.card}>{children}</GlassSurface>;
}

/** Secondary body copy for empty states and notes. */
export function BodyText({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return <Text style={[styles.body, { color: theme.textSecondary }]}>{children}</Text>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  card: { padding: Spacing.three, gap: Spacing.two },
  content: {
    gap: Spacing.three,
    padding: Spacing.three,
    paddingBottom: Spacing.six,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  // Large title, matching the iOS navigation large-title style; scales with Dynamic Type.
  title: { fontSize: 34, fontWeight: '700', letterSpacing: 0.4 },
  body: { fontSize: 17, lineHeight: 22 },
});
