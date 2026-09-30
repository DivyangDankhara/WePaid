import { Pressable, StyleSheet } from 'react-native';

import { AppText } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type ChipProps = {
  label: string;
  selected?: boolean;
  onPress: () => void;
  /** An emoji or a colour dot before the label. */
  leading?: string;
  accessibilityLabel?: string;
};

/** One choice among several (item, who paid, currency). Behaves as a radio button for screen readers. */
export function Chip({ label, selected = false, onPress, leading, accessibilityLabel }: ChipProps) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? theme.brandSoft : theme.card,
          borderColor: selected ? theme.brand : theme.border,
          opacity: pressed ? 0.8 : 1,
        },
      ]}>
      {leading ? <AppText style={styles.leading}>{leading}</AppText> : null}
      <AppText variant="label" numberOfLines={1}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 40,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one + 2,
    maxWidth: '100%',
  },
  leading: { fontSize: 18, lineHeight: 22 },
});
