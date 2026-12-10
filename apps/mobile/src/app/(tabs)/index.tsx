import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { formatMonth, formatMonthLong } from '@wepaid/core/domain/dates';
import { formatMoney } from '@wepaid/core/domain/money';

import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ExpenseRow } from '@/components/expense-row';
import { Screen } from '@/components/screen';
import { Empty, ErrorState, HomeSkeleton } from '@/components/states';
import { AppText } from '@/components/text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { CodeDisplay } from '@/components/onboarding/code-boxes';
import { useDashboard, useMembers, useRecentExpenses } from '@/lib/queries';
import { useHousehold } from '@/lib/session';
import { shareInvite } from '@/lib/share';

/** The month at a glance: GET /api/v1/summary, the same read-model as the web's Home. */
export default function HomeScreen() {
  const theme = useTheme();
  const { household, member } = useHousehold();
  const summary = useDashboard();
  const recent = useRecentExpenses();
  const members = useMembers();
  // Alone in the household: "who paid" says nothing yet, and the code to invite the others matters most.
  const alone = members.data?.length === 1;
  const invite = (
    <Card title="Invite your household" description="WePaid works when everyone adds what they pay. They create an account and enter this code.">
      <View style={styles.inviteCode}>
        <CodeDisplay code={household.inviteCode} />
      </View>
      <Button title="Share the invite" variant="outline" onPress={() => shareInvite(household)} />
    </Card>
  );

  if (summary.isPending) return <HomeSkeleton />;
  if (summary.isError) return <ErrorState error={summary.error} onRetry={() => summary.refetch()} />;

  const s = summary.data;
  const currency = s.currency;
  // Headline figures in whole units (₹18,993, not ₹18,992.50); rows keep their paise.
  const money = (minor: number) => formatMoney(minor, currency, { round: true });
  const people = [...s.people.members.filter((p) => p.memberId === member.id), ...s.people.members.filter((p) => p.memberId !== member.id)];
  const maxItem = s.topItems[0]?.total ?? 0;
  const refresh = () => Promise.all([summary.refetch(), recent.refetch(), members.refetch()]);

  const comparison =
    s.monthDeltaPct === null
      ? s.lastMonthTotal === 0
        ? 'Nothing recorded last month'
        : null
      : // A real minus (U+2212), not a hyphen.
        `${s.monthDeltaPct > 0 ? '+' : s.monthDeltaPct < 0 ? '−' : ''}${Math.abs(s.monthDeltaPct)}% vs ${formatMonth(s.lastMonth)} (${money(s.lastMonthTotal)})`;
  // "<1%" rather than "0%" for a share that isn't nothing.
  const percent = (share: number) => (share > 0 && share < 0.005 ? '<1%' : `${Math.round(share * 100)}%`);

  return (
    <Screen topInset onRefresh={refresh} refreshing={summary.isRefetching}>
      <View style={styles.hero}>
        <AppText variant="muted">
          {household.name} · {formatMonthLong(s.month)}
        </AppText>
        <AppText variant="display" numeric accessibilityLabel={`Household spending in ${formatMonthLong(s.month)}: ${money(s.monthTotal)}`}>
          {money(s.monthTotal)}
        </AppText>
        {comparison ? <AppText variant="muted">{comparison}</AppText> : null}
      </View>

      {s.itemCount === 0 ? (
        <>
          <Card>
            <Empty
              title="Add what you share"
              description="Every expense belongs to an item: the car, the kitchen, the geyser. Add one to start."
              action={<Button title="Add an item" variant="brand" onPress={() => router.push('/item/new')} />}
            />
          </Card>
          {alone ? invite : null}
        </>
      ) : (
        <>
          <Button title="Add expense" variant="brand" onPress={() => router.push('/expense/new')} />

          {alone ? invite : null}
          {alone ? null : (
          // Household spending is not split (docs/mobile.md): who paid and their part of the month, never ahead/behind.
          <Card title="Who paid this month">
            {people.map((p) => {
              const pct = Math.round(p.share * 100);
              return (
                <View
                  key={p.memberId}
                  style={styles.person}
                  accessible
                  accessibilityLabel={`${p.memberId === member.id ? 'You' : p.displayName}: paid ${money(p.paid)}${s.people.total ? `, ${pct}% of the month's spend` : ''}`}>
                  <Avatar name={p.displayName} color={p.color} />
                  <View style={styles.flex}>
                    <AppText variant="label" numberOfLines={1}>
                      {p.memberId === member.id ? 'You' : p.displayName}
                      {p.former ? <AppText variant="caption"> · left</AppText> : null}
                    </AppText>
                    <AppText variant="caption" numeric>
                      Paid {money(p.paid)}
                    </AppText>
                  </View>
                  {s.people.total ? (
                    <View style={styles.share}>
                      <AppText variant="label" numeric tone="muted">
                        {pct}%
                      </AppText>
                      <AppText variant="caption">of spend</AppText>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </Card>
          )}

          <Card title="Where it went" description="This month, by item">
            {s.topItems.length === 0 ? (
              <AppText variant="muted">Nothing recorded this month yet.</AppText>
            ) : (
              s.topItems.map((item) => (
                <View key={item.itemId} style={styles.item} accessible accessibilityLabel={`${item.name}: ${money(item.total)}, ${percent(item.share)} of the month`}>
                  <View style={styles.itemLine}>
                    <AppText style={styles.emoji}>{item.emoji}</AppText>
                    <AppText variant="label" style={styles.flex} numberOfLines={1}>
                      {item.name}
                    </AppText>
                    <AppText variant="caption" numeric>
                      {percent(item.share)}
                    </AppText>
                    <AppText variant="label" numeric>
                      {money(item.total)}
                    </AppText>
                  </View>
                  <View style={[styles.track, { backgroundColor: theme.muted }]}>
                    <View style={[styles.bar, { backgroundColor: theme.brand, width: `${maxItem ? (item.total / maxItem) * 100 : 0}%` }]} />
                  </View>
                </View>
              ))
            )}
          </Card>

          <Card
            title="Recent"
            action={<Button title="All" variant="ghost" onPress={() => router.navigate('/expenses')} accessibilityLabel="All expenses" />}>
            {recent.data?.length ? (
              recent.data.map((e) => (
                <ExpenseRow key={e.id} expense={e} currency={currency} meId={member.id} onPress={() => router.push(`/expense/${e.id}`)} />
              ))
            ) : recent.isError ? (
              // A failed request is not "no expenses".
              <View style={styles.recentProblem}>
                <AppText variant="muted" style={styles.flex}>
                  Couldn&apos;t load recent expenses.
                </AppText>
                <Button title="Try again" variant="outline" onPress={() => recent.refetch()} />
              </View>
            ) : (
              <AppText variant="muted">{recent.isPending ? 'Loading…' : 'No expenses yet.'}</AppText>
            )}
          </Card>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { gap: Spacing.one, marginTop: Spacing.two },
  inviteCode: { alignItems: 'center', paddingVertical: Spacing.one },
  flex: { flex: 1 },
  person: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  share: { alignItems: 'flex-end' },
  item: { gap: Spacing.one + 2 },
  itemLine: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  emoji: { fontSize: 18, lineHeight: 22 },
  track: { height: 8, borderRadius: Radius.pill, overflow: 'hidden' },
  bar: { height: 8, borderRadius: Radius.pill },
  recentProblem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
});
