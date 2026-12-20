import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** The iOS Reduce Transparency setting, kept live. Always false on Android, which has no such setting. */
export function useReduceTransparency() {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceTransparencyEnabled()
      .then((value) => active && setEnabled(value))
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setEnabled);
    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  return enabled;
}
