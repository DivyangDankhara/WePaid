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
      role="button"
      aria-label="Back"
      onPress={back}
      hitSlop={8}
      style={({ pressed }) => [styles.button, { backgroundColor: theme.muted, opacity: pressed ? 0.7 : 1 }]}>
      <AppText style={[styles.arrow, { color: theme.foreground }]}>←</AppText>
    </Pressable>
  );
}

/** A text button in a modal's navigation bar ("Cancel"): closes it, or goes Home when there is no history. */
export function HeaderTextButton({ title, onPress }: { title: string; onPress?: () => void }) {
  const close = onPress ?? (() => (router.canGoBack() ? router.back() : router.replace('/')));
  return (
    <Pressable role="button" aria-label={title} onPress={close} hitSlop={12} style={({ pressed }) => [styles.text, { opacity: pressed ? 0.6 : 1 }]}>
      <AppText variant="label" tone="brand" style={styles.textLabel}>
        {title}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  text: { minHeight: TouchTarget, minWidth: TouchTarget, justifyContent: 'center' },
  textLabel: { fontSize: 16 },
  button: { width: TouchTarget - 4, height: TouchTarget - 4, borderRadius: TouchTarget, alignItems: 'center', justifyContent: 'center' },
  arrow: { fontSize: 22, lineHeight: 26, fontWeight: '600' },
});
