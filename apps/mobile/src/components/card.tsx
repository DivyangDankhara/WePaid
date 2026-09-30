import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type CardProps = { title?: string; description?: string; action?: ReactNode; children: ReactNode };

export function Card({ title, description, action, children }: CardProps) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
      {title ? (
        <View style={styles.header}>
          <View style={styles.titles}>
            <AppText variant="heading" accessibilityRole="header">
              {title}
            </AppText>
            {description ? <AppText variant="caption">{description}</AppText> : null}
          </View>
          {action}
        </View>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.four, gap: Spacing.three },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.three },
  titles: { flex: 1, gap: 2 },
});
