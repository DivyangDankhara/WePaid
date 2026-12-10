import { router } from 'expo-router';
import { ActivityIndicator, RefreshControl, SectionList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ApiExpense } from '@wepaid/core/api/client';
import { relativeDay } from '@wepaid/core/domain/dates';
import { formatMoney } from '@wepaid/core/domain/money';

import { Button } from '@/components/button';
import { ExpenseRow } from '@/components/expense-row';
import { Empty, ErrorState, ListSkeleton } from '@/components/states';
import { AppText } from '@/components/text';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useExpensePages } from '@/lib/queries';
import { useHousehold } from '@/lib/session';

type Section = { date: string; total: number; data: ApiExpense[] };

/** Newest first, one section per day; pages of 50 load as you scroll. */
export default function ExpensesScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { household, member } = useHousehold();
  const pages = useExpensePages();

  if (pages.isPending) return <ListSkeleton />;
  // Only a failed first load replaces the list; a failed "load more" keeps what is already shown.
  if (pages.isError && !pages.data) return <ErrorState error={pages.error} onRetry={() => pages.refetch()} />;

  const sections: Section[] = [];
  // Offset pages can overlap when someone adds an expense between them: show each expense once.
  const seen = new Set<string>();
  for (const expense of pages.data.pages.flatMap((p) => p.data)) {
    if (seen.has(expense.id)) continue;
    seen.add(expense.id);
    const last = sections.at(-1);
    if (last?.date === expense.date) {
      last.data.push(expense);
      last.total += expense.amountMinor;
    } else sections.push({ date: expense.date, total: expense.amountMinor, data: [expense] });
  }

  return (
    <SectionList
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + Spacing.four, paddingBottom: insets.bottom + Spacing.six }]}
      sections={sections}
      keyExtractor={(e) => e.id}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={
        <View style={styles.header}>
          <AppText variant="title" accessibilityRole="header">
            Expenses
          </AppText>
          <Button title="Add" variant="brand" onPress={() => router.push('/expense/new')} accessibilityLabel="Add expense" />
        </View>
      }
      ListEmptyComponent={
        <Empty
          title="No expenses yet"
          description="Everything anyone in the household records shows up here."
          action={<Button title="Add the first one" variant="brand" onPress={() => router.push('/expense/new')} />}
        />
      }
      renderSectionHeader={({ section }) => (
        <View style={styles.day}>
          <AppText variant="label">{relativeDay(section.date, undefined, household.timeZone)}</AppText>
          <AppText variant="caption" numeric>
            {formatMoney(section.total, household.currency)}
          </AppText>
        </View>
      )}
      renderItem={({ item }) => (
        <ExpenseRow expense={item} currency={household.currency} meId={member.id} onPress={() => router.push(`/expense/${item.id}`)} />
      )}
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (pages.hasNextPage && !pages.isFetchingNextPage && !pages.isFetchNextPageError) void pages.fetchNextPage();
      }}
      ListFooterComponent={
        pages.isFetchingNextPage ? (
          <ActivityIndicator style={styles.more} color={theme.mutedForeground} />
        ) : pages.isFetchNextPageError ? (
          <View style={styles.more}>
            <AppText variant="muted" style={styles.moreText}>
              Couldn&apos;t load older expenses.
            </AppText>
            <Button title="Try again" variant="outline" onPress={() => void pages.fetchNextPage()} />
          </View>
        ) : null
      }
      refreshControl={<RefreshControl refreshing={pages.isRefetching && !pages.isFetchingNextPage} onRefresh={() => pages.refetch()} tintColor={theme.mutedForeground} />}
    />
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: Spacing.four, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.two },
  day: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingTop: Spacing.four, paddingBottom: Spacing.one },
  more: { marginVertical: Spacing.four, alignItems: 'center', gap: Spacing.two },
  moreText: { textAlign: 'center' },
});
