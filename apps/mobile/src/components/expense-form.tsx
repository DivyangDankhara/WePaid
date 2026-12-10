import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type TextInput } from 'react-native';
import type { ApiExpenseDetail } from '@wepaid/core/api/client';
import { expenseInput, type ExpenseInput } from '@wepaid/core/application/validation';
import { ITEM_CATEGORY_META } from '@wepaid/core/domain/constants';
import { todayISO } from '@wepaid/core/domain/dates';
import { currencySymbol, toInputValue } from '@wepaid/core/domain/money';

import { Button } from '@/components/button';
import { Chip } from '@/components/chip';
import { DateField } from '@/components/date-field';
import { Field } from '@/components/field';
import { ErrorState, Loading, Problem } from '@/components/states';
import { AppText } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { fieldErrorsOf, messageFor } from '@/lib/api';
import { takeCreatedItem } from '@/lib/created-item';
import { focusFirstError } from '@/lib/focus-first-error';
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
  const amountRef = useRef<TextInput>(null);
  const labelRef = useRef<TextInput>(null);
  const noteRef = useRef<TextInput>(null);
  const fields: Parameters<typeof focusFirstError>[0] = [
    ['amount', amountRef],
    ['label', labelRef],
    ['note', noteRef],
  ];
  const set = <K extends keyof ExpenseInput>(key: K, value: ExpenseInput[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  // Back from "New item": that item is the one this expense is for.
  useFocusEffect(
    useCallback(() => {
      const created = takeCreatedItem();
      if (created) {
        setValues((v) => ({ ...v, itemId: created }));
        setErrors((e) => ({ ...e, itemId: undefined }));
      }
    }, []),
  );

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
      focusFirstError(fields, checked.errors);
      return;
    }
    // Send what was typed ("1,500.50"): the server parses it in the household's currency.
    save.mutate(input, {
      onSuccess: () => {
        success();
        onSaved();
      },
      onError: (error) => {
        const fieldErrors = fieldErrorsOf(error);
        setErrors(fieldErrors);
        setProblem(messageFor(error));
        if (Object.values(fieldErrors).some(Boolean)) focusFirstError(fields, fieldErrors);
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
              role="button"
              aria-label={expense ? 'Save changes' : 'Add expense'}
              aria-disabled={save.isPending}
              aria-busy={save.isPending}
              hitSlop={12}
              style={styles.headerSave}>
              {save.isPending ? <ActivityIndicator /> : <AppText variant="label" tone="brand">{expense ? 'Save' : 'Add'}</AppText>}
            </Pressable>
          ),
        }}
      />
      <Field
        ref={amountRef}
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

      <View style={styles.group} role="radiogroup" aria-label="Item">
        <AppText variant="label">Item</AppText>
        <View style={styles.chips}>
          {itemOptions.map((i) => (
            <Chip key={i.id} label={i.name} leading={i.emoji} selected={i.id === itemId} onPress={() => set('itemId', i.id)} />
          ))}
          <Chip
            label="New item"
            leading="＋"
            role="button"
            accessibilityLabel="Add a new item"
            onPress={() => {
              // Keep the item that was picked for you (the only one) picked, whatever the list becomes.
              if (!values.itemId && itemId) set('itemId', itemId);
              router.push({ pathname: '/item/new', params: { for: 'expense' } });
            }}
          />
        </View>
        {errors.itemId ? (
          <AppText variant="caption" tone="destructive">
            {errors.itemId}
          </AppText>
        ) : null}
      </View>

      <View style={styles.group} role="radiogroup" aria-label="Paid by">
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
          ref={labelRef}
          label="Label (optional)"
          value={values.label ?? ''}
          onChangeText={(t) => set('label', t)}
          placeholder={suggestions[0] ? `e.g. ${suggestions[0]}` : 'e.g. Fuel'}
          autoCapitalize="sentences"
          error={errors.label}
        />
        {suggestions.length ? (
          <View style={styles.chips} role="list" aria-label="Suggested labels">
            {suggestions.map((s) => (
              <Chip key={s} label={s} role="checkbox" selected={values.label === s} onPress={() => set('label', values.label === s ? '' : s)} />
            ))}
          </View>
        ) : null}
      </View>

      <Field ref={noteRef} label="Note (optional)" value={values.note ?? ''} onChangeText={(t) => set('note', t)} multiline error={errors.note} />

      {forOnly.length ? (
        <AppText variant="caption">For {forOnly.join(', ')} only. Change who it was for on the web.</AppText>
      ) : null}

      <Problem>{problem}</Problem>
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
