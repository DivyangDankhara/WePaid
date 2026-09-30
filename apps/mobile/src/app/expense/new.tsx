import { router } from 'expo-router';

import { ExpenseForm } from '@/components/expense-form';
import { Screen } from '@/components/screen';

export default function NewExpenseScreen() {
  return (
    <Screen keyboard>
      <ExpenseForm onSaved={() => router.back()} />
    </Screen>
  );
}
