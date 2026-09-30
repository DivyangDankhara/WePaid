import { Pressable, StyleSheet, View } from 'react-native';
import type { ApiExpense } from '@wepaid/core/api/client';
import { formatMoney } from '@wepaid/core/domain/money';

import { AppText } from '@/components/text';
import { Radius, Spacing, TouchTarget } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = { expense: ApiExpense; currency: string; meId: string; onPress: () => void };

export function ExpenseRow({ expense, currency, meId, onPress }: Props) {
  const theme = useTheme();
  const payer = expense.paidBy.id === meId ? 'You' : expense.paidBy.displayName;
  const amount = formatMoney(expense.amountMinor, currency);
  const title = expense.label ? `${expense.item.name} · ${expense.label}` : expense.item.name;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${amount}, paid by ${payer}`}
      accessibilityHint="Opens the expense to edit or delete it"
      onPress={onPress}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}>
      <View style={[styles.emoji, { backgroundColor: theme.muted }]}>
        <AppText style={styles.emojiText}>{expense.item.emoji}</AppText>
      </View>
      <View style={styles.main}>
        <AppText variant="label" numberOfLines={1}>
          {title}
        </AppText>
        <AppText variant="caption" numberOfLines={1}>
          {payer} paid{expense.note ? ` · ${expense.note}` : ''}
        </AppText>
      </View>
      <AppText variant="label" numeric>
        {amount}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: TouchTarget + 8, flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.two },
  emoji: { width: 40, height: 40, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
  emojiText: { fontSize: 20, lineHeight: 24 },
  main: { flex: 1, gap: 2 },
});
