import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/text';
import { FloatShadow, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = { emoji: string; title: string; description: string; onPress: () => void };

/** A big, tappable way forward: "Join your household" / "Start a new one". */
export function ChoiceCard({ emoji, title, description, onPress }: Props) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={description}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        FloatShadow,
        { backgroundColor: theme.card, borderColor: theme.border, transform: [{ scale: pressed ? 0.98 : 1 }] },
      ]}>
      <View style={[styles.badge, { backgroundColor: theme.brandSoft }]}>
        <AppText style={styles.emoji}>{emoji}</AppText>
      </View>
      <View style={styles.text}>
        <AppText variant="heading">{title}</AppText>
        <AppText variant="muted">{description}</AppText>
      </View>
      <AppText style={[styles.chevron, { color: theme.mutedForeground }]}>›</AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.four,
    padding: Spacing.four,
    borderRadius: Radius.lg + 4,
    borderWidth: 1,
  },
  badge: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 28, lineHeight: 34 },
  text: { flex: 1, gap: 2 },
  chevron: { fontSize: 30, lineHeight: 32, fontWeight: '300' },
});
