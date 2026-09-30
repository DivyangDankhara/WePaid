import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { AppText } from '@/components/text';
import { TouchTarget } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** A round back arrow for screens without a navigation bar. Goes to `fallback` when there is no history. */
export function BackButton({ onPress, fallback = '/welcome' }: { onPress?: () => void; fallback?: Href }) {
  const theme = useTheme();
  const back = onPress ?? (() => (router.canGoBack() ? router.back() : router.replace(fallback)));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Back"
      onPress={back}
      hitSlop={8}
      style={({ pressed }) => [styles.button, { backgroundColor: theme.muted, opacity: pressed ? 0.7 : 1 }]}>
      <AppText style={[styles.arrow, { color: theme.foreground }]}>←</AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: TouchTarget - 4, height: TouchTarget - 4, borderRadius: TouchTarget, alignItems: 'center', justifyContent: 'center' },
  arrow: { fontSize: 22, lineHeight: 26, fontWeight: '600' },
});
