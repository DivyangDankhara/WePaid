import { useEffect, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View, type DimensionValue } from 'react-native';

import { Button } from '@/components/button';
import { AppText } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { announce } from '@/lib/announce';
import { messageFor } from '@/lib/api';

export function Loading({ label = 'Loading' }: { label?: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.center, { backgroundColor: theme.background }]} accessibilityLabel={label}>
      <ActivityIndicator color={theme.mutedForeground} />
    </View>
  );
}

/** A grey block where text or a figure is about to appear. */
function Bone({ width = '100%', height = 14, round = false }: { width?: DimensionValue; height?: number; round?: boolean }) {
  const theme = useTheme();
  return <View style={{ width, height, borderRadius: round ? height / 2 : Radius.sm, backgroundColor: theme.muted }} />;
}

/** Home's shape while its summary loads: the total, the button, and two cards. */
export function HomeSkeleton() {
  const theme = useTheme();
  return (
    <View style={[styles.skeleton, { backgroundColor: theme.background }]} aria-busy aria-label="Loading this month">
      <View style={styles.bones}>
        <Bone width="55%" />
        <Bone width="45%" height={40} />
        <Bone width="65%" />
      </View>
      <Bone height={48} />
      {[0, 1].map((card) => (
        <View key={card} style={[styles.card, { borderColor: theme.border, backgroundColor: theme.card }]}>
          <Bone width="40%" height={18} />
          {[0, 1, 2].map((row) => (
            <View key={row} style={styles.boneRow}>
              <Bone width={32} height={32} round />
              <View style={[styles.bones, styles.flex]}>
                <Bone width="60%" />
                <Bone width="35%" height={12} />
              </View>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/** The expense list's shape while its first page loads: a heading and a few rows. */
export function ListSkeleton() {
  const theme = useTheme();
  return (
    <View style={[styles.skeleton, { backgroundColor: theme.background }]} aria-busy aria-label="Loading expenses">
      <Bone width="40%" height={28} />
      {[0, 1, 2, 3, 4, 5].map((row) => (
        <View key={row} style={styles.boneRow}>
          <Bone width={36} height={36} round />
          <View style={[styles.bones, styles.flex]}>
            <Bone width="55%" />
            <Bone width="30%" height={12} />
          </View>
          <Bone width={64} />
        </View>
      ))}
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

/** Why a save or sign-in failed, under the form. Read out as it appears: live region on Android and the web, an announcement on iOS. */
export function Problem({ children }: { children: string | null | undefined }) {
  useEffect(() => announce(children), [children]);
  if (!children) return null;
  return (
    <AppText variant="muted" tone="destructive" aria-live="assertive">
      {children}
    </AppText>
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
  skeleton: { flex: 1, gap: Spacing.four, paddingHorizontal: Spacing.four, paddingTop: Spacing.six + Spacing.four },
  bones: { gap: Spacing.two },
  boneRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  card: { gap: Spacing.three, padding: Spacing.four, borderWidth: 1, borderRadius: Radius.lg },
  flex: { flex: 1 },
});
