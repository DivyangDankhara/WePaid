import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import type { ApiExpenseDetail } from '@wepaid/core/api/client';
import { expenseInput, type ExpenseInput } from '@wepaid/core/application/validation';
import { ITEM_CATEGORY_META } from '@wepaid/core/domain/constants';
import { todayISO } from '@wepaid/core/domain/dates';
import { currencySymbol, toInputValue } from '@wepaid/core/domain/money';

import { Button } from '@/components/button';
import { Chip } from '@/components/chip';
import { DateField } from '@/components/date-field';
import { Field } from '@/components/field';
import { ErrorState, Loading } from '@/components/states';
import { AppText } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { fieldErrorsOf, messageFor } from '@/lib/api';
import { success } from '@/lib/haptics';
import { useItems, useLabels, useMembers, useSaveExpense } from '@/lib/queries';
import { useHousehold } from '@/lib/session';
import { validate, type FieldErrors } from '@/lib/validate';

type Props = {
  /** Editing this expense; a new one when absent. */
  expense?: ApiExpenseDetail;
  onSaved: () => void;
};

/** Add or edit a household expense: amount, item, who paid, when, and an optional label and note. */
export function ExpenseForm({ expense, onSaved }: Props) {
  const { member, household } = useHousehold();
  const editing = expense !== undefined;
  const items = useItems(editing);
  const members = useMembers(editing);
  const labels = useLabels();
  const save = useSaveExpense(expense?.id);

  const [values, setValues] = useState<ExpenseInput>(() => ({
    amount: expense ? toInputValue(expense.amountMinor, household.currency) : '',
    itemId: expense?.itemId ?? '',
    paidByMemberId: expense?.paidByMemberId ?? member.id,
    date: expense?.date ?? todayISO(),
    label: expense?.label ?? '',
    note: expense?.note ?? '',
  }));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const set = <K extends keyof ExpenseInput>(key: K, value: ExpenseInput[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  if (items.isPending || members.isPending) return <Loading />;
  if (items.isError || members.isError) {
    return (
      <ErrorState
        error={items.error ?? members.error}
        onRetry={() => {
          void items.refetch();
          void members.refetch();
        }}
      />
    );
  }

  // An expense on an archived item, or paid by someone who has left, still shows its own choice.
  const itemOptions = items.data.filter((i) => !i.isArchived || i.id === expense?.itemId);
  const payerOptions = members.data.filter((m) => m.leftAt === null || m.id === expense?.paidByMemberId);
  const forOnly = expense?.participantMemberIds.map((id) => members.data.find((m) => m.id === id)?.displayName ?? 'someone who left') ?? [];
  // You first, then everyone else as listed.
  const payers = [...payerOptions.filter((m) => m.id === member.id), ...payerOptions.filter((m) => m.id !== member.id)];
  // With a single item there is nothing to choose.
  const itemId = values.itemId || (itemOptions.length === 1 ? itemOptions[0].id : '');
  const item = itemOptions.find((i) => i.id === itemId);
  const suggestions = item
    ? [...new Set([...(labels.data?.byItem[item.id] ?? []), ...(ITEM_CATEGORY_META[item.category]?.labels ?? [])])].slice(0, 8)
    : [];

  const submit = () => {
    setProblem(null);
    const input = { ...values, itemId };
    const checked = validate(expenseInput, input);
    if (!checked.ok) {
      setErrors(checked.errors);
      return;
    }
    // Send what was typed ("1,500.50"): the server parses it in the household's currency.
    save.mutate(input, {
      onSuccess: () => {
        success();
        onSaved();
      },
      onError: (error) => {
        setErrors(fieldErrorsOf(error));
        setProblem(messageFor(error));
      },
    });
  };

  return (
    <View style={styles.form}>
      {/* Save in the header too: on a phone the button at the end of the form sits under the keypad. */}
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable
              onPress={submit}
              disabled={save.isPending}
              accessibilityRole="button"
              accessibilityLabel={expense ? 'Save changes' : 'Add expense'}
              accessibilityState={{ disabled: save.isPending, busy: save.isPending }}
              hitSlop={12}
              style={styles.headerSave}>
              {save.isPending ? <ActivityIndicator /> : <AppText variant="label" tone="brand">{expense ? 'Save' : 'Add'}</AppText>}
            </Pressable>
          ),
        }}
      />
      <Field
        label="Amount"
        size="large"
        value={values.amount}
        onChangeText={(t) => set('amount', t)}
        keyboardType="decimal-pad"
        placeholder="0"
        autoFocus={!expense}
        error={errors.amount}
        prefix={<AppText variant="title" tone="muted">{currencySymbol(household.currency)}</AppText>}
      />

      <View style={styles.group} accessibilityRole="radiogroup" accessibilityLabel="Item">
        <AppText variant="label">Item</AppText>
        <View style={styles.chips}>
          {itemOptions.map((i) => (
            <Chip key={i.id} label={i.name} leading={i.emoji} selected={i.id === itemId} onPress={() => set('itemId', i.id)} />
          ))}
          <Chip label="New item" leading="＋" onPress={() => router.push('/item/new')} accessibilityLabel="Add a new item" />
        </View>
        {errors.itemId ? (
          <AppText variant="caption" tone="destructive">
            {errors.itemId}
          </AppText>
        ) : null}
      </View>

      <View style={styles.group} accessibilityRole="radiogroup" accessibilityLabel="Paid by">
        <AppText variant="label">Paid by</AppText>
        <View style={styles.chips}>
          {payers.map((m) => (
            <Chip
              key={m.id}
              label={m.id === member.id ? 'You' : m.displayName}
              selected={m.id === values.paidByMemberId}
              onPress={() => set('paidByMemberId', m.id)}
            />
          ))}
        </View>
      </View>

      <DateField label="Date" value={values.date} onChange={(d) => set('date', d)} error={errors.date} />

      <View style={styles.group}>
        <Field
          label="Label (optional)"
          value={values.label ?? ''}
          onChangeText={(t) => set('label', t)}
          placeholder={suggestions[0] ? `e.g. ${suggestions[0]}` : 'e.g. Fuel'}
          autoCapitalize="sentences"
          error={errors.label}
        />
        {suggestions.length ? (
          <View style={styles.chips} accessibilityLabel="Suggested labels">
            {suggestions.map((s) => (
              <Chip key={s} label={s} selected={values.label === s} onPress={() => set('label', values.label === s ? '' : s)} />
            ))}
          </View>
        ) : null}
      </View>

      <Field label="Note (optional)" value={values.note ?? ''} onChangeText={(t) => set('note', t)} multiline error={errors.note} />

      {forOnly.length ? (
        <AppText variant="caption">For {forOnly.join(', ')} only. Change who it was for on the web.</AppText>
      ) : null}

      {problem ? (
        <AppText variant="muted" tone="destructive" accessibilityLiveRegion="assertive">
          {problem}
        </AppText>
      ) : null}
      <Button title={expense ? 'Save changes' : 'Add expense'} variant="brand" onPress={submit} loading={save.isPending} />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: Spacing.five },
  group: { gap: Spacing.two },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  headerSave: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'flex-end' },
});
