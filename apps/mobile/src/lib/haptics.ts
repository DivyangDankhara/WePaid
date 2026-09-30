import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/** A small "it worked" buzz on phones (joined, created, saved). Nothing on the web preview. */
export function success() {
  if (Platform.OS !== 'web') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
}

/** A light tap when a choice is made. */
export function tap() {
  if (Platform.OS !== 'web') void Haptics.selectionAsync();
}
