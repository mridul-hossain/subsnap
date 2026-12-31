import { AccessibilityInfo, Platform, type HostInstance } from 'react-native';

/** Longer than a dialog's fade-out. A focus event sent before the dialog is gone is lost. */
export const REFOCUS_AFTER_CLOSE_MS = 500;

/** Moves screen-reader focus to a control. TalkBack ignores 'focus'; a hover enter moves its focus like touch. */
export const moveScreenReaderFocus = (control: HostInstance) =>
  AccessibilityInfo.sendAccessibilityEvent(
    control,
    Platform.OS === 'android' ? 'viewHoverEnter' : 'focus',
  );
