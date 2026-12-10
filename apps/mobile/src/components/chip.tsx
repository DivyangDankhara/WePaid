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
  /**
   * What a screen reader calls it: one choice among several ("radio", the default), an on/off
   * suggestion ("checkbox"), or an action such as "New item" ("button").
   */
  role?: 'radio' | 'checkbox' | 'button';
};

/** One choice among several (item, who paid, currency), a suggestion to toggle, or a small action. */
export function Chip({ label, selected = false, onPress, leading, accessibilityLabel, role = 'radio' }: ChipProps) {
  const theme = useTheme();
  const choice = role !== 'button';
  return (
    <Pressable
      role={role}
      aria-checked={choice ? selected : undefined}
      aria-label={accessibilityLabel ?? label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [
        styles.chip,
        // Selected is more than a tint: a 2px border (padding shrinks by the extra pixel, so nothing moves).
        selected ? styles.selected : null,
        {
          backgroundColor: selected ? theme.brandSoft : theme.card,
          borderColor: selected ? theme.brand : theme.border,
          opacity: pressed ? 0.8 : 1,
        },
      ]}>
      {leading ? (
        <AppText style={styles.leading} aria-hidden={!!label}>
          {leading}
        </AppText>
      ) : null}
      {label ? (
        <AppText variant="label" numberOfLines={1}>
          {label}
        </AppText>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 40,
    minWidth: 40,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one + 2,
    maxWidth: '100%',
  },
  selected: { borderWidth: 2, paddingHorizontal: Spacing.three - 1 },
  leading: { fontSize: 18, lineHeight: 22 },
});
