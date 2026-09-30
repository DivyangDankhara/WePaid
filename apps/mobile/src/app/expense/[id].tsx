import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { formatDateFull } from '@wepaid/core/domain/dates';
import { formatMoney } from '@wepaid/core/domain/money';

import { Button } from '@/components/button';
import { ExpenseForm } from '@/components/expense-form';
import { Screen } from '@/components/screen';
import { ErrorState, Loading } from '@/components/states';
import { AppText } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { messageFor } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { useDeleteExpense, useExpense } from '@/lib/queries';
import { useHousehold } from '@/lib/session';

export default function ExpenseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { household } = useHousehold();
  const expense = useExpense(id);
  const remove = useDeleteExpense();
  const [problem, setProblem] = useState<string | null>(null);

  if (expense.isPending) return <Loading />;
  if (expense.isError) return <ErrorState error={expense.error} onRetry={() => expense.refetch()} />;

  const e = expense.data;
  const onDelete = async () => {
    const label = `${formatMoney(e.amountMinor, household.currency)}${e.label ? ` for ${e.label}` : ''} on ${formatDateFull(e.date)}`;
    if (!(await confirm('Delete this expense?', `${label}. It disappears for everyone in the household.`, 'Delete'))) return;
    setProblem(null);
    remove.mutate(e.id, { onSuccess: () => router.back(), onError: (error) => setProblem(messageFor(error)) });
  };

  return (
    <Screen keyboard>
      <ExpenseForm expense={e} onSaved={() => router.back()} />
      <View style={styles.danger}>
        {problem ? (
          <AppText variant="muted" tone="destructive">
            {problem}
          </AppText>
        ) : null}
        <Button title="Delete expense" variant="destructive" onPress={onDelete} loading={remove.isPending} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  danger: { gap: Spacing.two, marginTop: Spacing.four },
});
