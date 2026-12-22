import { SymbolView } from 'expo-symbols';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { PillButton } from '@/components/pill-button';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
};

const ICON_SIZE = 28;
const BADGE_SIZE = 56;

/**
 * Destructive confirmation dialog: a solid surface card over a dimmed backdrop (solid, not glass, so danger text
 * keeps its contrast). Tapping outside, Cancel or Android Back cancel; only the red button confirms.
 */
export function ConfirmSheet(props: Props) {
  const { visible, title, message, confirmLabel, cancelLabel, onConfirm, onCancel } = props;
  const theme = useTheme();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onCancel}>
      <View style={[styles.scrim, { backgroundColor: theme.scrim }]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onCancel}
          accessible={false}
          importantForAccessibility="no"
        />
        <View
          accessibilityViewIsModal
          onAccessibilityEscape={onCancel}
          style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.glassBorder }]}>
          <ScrollView contentContainerStyle={styles.content} bounces={false}>
            <View
              style={[styles.badge, { backgroundColor: theme.dangerSoft }]}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants">
              <SymbolView
                name={{ ios: 'trash.fill', android: 'delete' }}
                size={ICON_SIZE}
                tintColor={theme.danger}
              />
            </View>
            <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
              {title}
            </Text>
            <Text style={[styles.message, { color: theme.textSecondary }]}>{message}</Text>
            <View style={styles.actions}>
              <PillButton filled tone="danger" label={confirmLabel} onPress={onConfirm} />
              <PillButton filled tone="neutral" label={cancelLabel} onPress={onCancel} />
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'center', padding: Spacing.four },
  card: {
    width: '100%',
    maxWidth: MaxContentWidth / 2,
    maxHeight: '90%',
    alignSelf: 'center',
    borderRadius: Radius.large,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  content: { padding: Spacing.four, gap: Spacing.three, alignItems: 'center' },
  badge: {
    width: BADGE_SIZE,
    height: BADGE_SIZE,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 20, fontWeight: '600', textAlign: 'center' },
  message: { fontSize: 17, lineHeight: 22, textAlign: 'center' },
  actions: { alignSelf: 'stretch', gap: Spacing.two, marginTop: Spacing.two },
});
