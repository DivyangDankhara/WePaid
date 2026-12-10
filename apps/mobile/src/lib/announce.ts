import { AccessibilityInfo, Platform } from 'react-native';

/**
 * Say a message to a screen reader now: a failed save, a problem signing in. Android and the web read
 * `aria-live` regions by themselves; iOS has no live regions, so it is told directly.
 */
export function announce(message: string | null | undefined) {
  if (message && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(message);
}
