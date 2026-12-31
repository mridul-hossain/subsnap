import { useHeaderHeight } from 'expo-router/react-navigation';
import type { ReactNode, Ref } from 'react';
import {
  AccessibilityInfo,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  type HostInstance,
  type ScrollViewInstance,
} from 'react-native';

import { Backdrop, MaxContentWidth, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

/** Scrolling form under a native header, over the app backdrop. The keyboard never covers the focused field. */
export function FormScreen({
  children,
  ref,
}: {
  children: ReactNode;
  ref?: Ref<ScrollViewInstance>;
}) {
  const headerHeight = useHeaderHeight();
  const backdrop = Backdrop[useColorScheme() === 'dark' ? 'dark' : 'light'];
  return (
    <KeyboardAvoidingView
      // Android only. An iOS modal does not start at the top of the screen, so the offset would be wrong there;
      // the scroll view's own keyboard insets are exact.
      enabled={Platform.OS === 'android'}
      behavior="padding"
      keyboardVerticalOffset={headerHeight}
      style={[
        styles.fill,
        { backgroundColor: backdrop.stops[0], backgroundImage: backdrop.gradient },
      ]}>
      <ScrollView
        ref={ref}
        automaticallyAdjustKeyboardInsets
        contentInsetAdjustmentBehavior="automatic"
        // A tap on a suggestion or a button works while the keyboard is open.
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Scrolls to a control and gives it focus: the keyboard for a text input, screen-reader focus for a button. */
export function goToField(
  scroll: ScrollViewInstance | null,
  field: HostInstance,
  isInput: boolean,
) {
  if (isInput) field.focus();
  else {
    Keyboard.dismiss();
    // TalkBack ignores 'focus'; a hover enter moves its focus like touch.
    AccessibilityInfo.sendAccessibilityEvent(
      field,
      Platform.OS === 'android' ? 'viewHoverEnter' : 'focus',
    );
  }
  const content = scroll?.getInnerViewRef();
  // Stops above the control, so its label shows too.
  if (content)
    field.measureLayout(content, (_x, y) => scroll?.scrollTo({ y: Math.max(y - Spacing.six, 0) }));
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: {
    padding: Spacing.three,
    paddingBottom: Spacing.six,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
});
