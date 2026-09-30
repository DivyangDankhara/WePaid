import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { AppText } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { messageFor } from '@/lib/api';

export function Loading({ label = 'Loading' }: { label?: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.center, { backgroundColor: theme.background }]} accessibilityLabel={label}>
      <ActivityIndicator color={theme.mutedForeground} />
    </View>
  );
}

/** A request failed: say why, offer to try again. */
export function ErrorState({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const theme = useTheme();
  return (
    <View style={[styles.center, { backgroundColor: theme.background }]}>
      <AppText variant="heading">Couldn&apos;t load this</AppText>
      <AppText variant="muted" style={styles.text}>
        {messageFor(error)}
      </AppText>
      <Button title="Try again" variant="outline" onPress={onRetry} />
    </View>
  );
}

export function Empty({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <View style={styles.empty}>
      <AppText variant="heading" style={styles.text}>
        {title}
      </AppText>
      {description ? (
        <AppText variant="muted" style={styles.text}>
          {description}
        </AppText>
      ) : null}
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.three, padding: Spacing.five },
  empty: { alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.six, paddingHorizontal: Spacing.four },
  text: { textAlign: 'center' },
});
