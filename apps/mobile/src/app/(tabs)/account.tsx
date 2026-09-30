import { StyleSheet, View } from 'react-native';
import { CURRENCIES, TIME_ZONES } from '@wepaid/core/domain/constants';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { CodeDisplay } from '@/components/onboarding/code-boxes';
import { Screen } from '@/components/screen';
import { AppText } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { useMembers } from '@/lib/queries';
import { useHousehold, useSession } from '@/lib/session';
import { shareInvite } from '@/lib/share';

export default function AccountScreen() {
  const { me, signOut } = useSession();
  const { household, member } = useHousehold();
  const members = useMembers();
  const currency = CURRENCIES.find((c) => c.code === household.currency)?.label ?? household.currency;
  const zone = TIME_ZONES.find((z) => z.id === household.timeZone)?.label ?? household.timeZone;

  return (
    <Screen topInset>
      <AppText variant="title" accessibilityRole="header">
        Account
      </AppText>

      <Card title={me?.user.name ?? member.displayName} description={me?.user.email}>
        <Button title="Sign out" variant="destructive" onPress={signOut} />
      </Card>

      <Card title={household.name} description={`${member.role === 'owner' ? 'You own this household' : 'Member'} · ${members.data?.length ?? '…'} people`}>
        <Row label="Currency" value={currency} />
        <Row label="Time zone" value={zone} />
        <View style={styles.invite}>
          <AppText variant="caption">Invite code</AppText>
          <CodeDisplay code={household.inviteCode} />
        </View>
        <Button title="Share invite" variant="outline" onPress={() => shareInvite(household)} />
        <AppText variant="caption">Name, currency, members and time zone are changed on the web for now.</AppText>
      </Card>
    </Screen>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <AppText variant="muted">{label}</AppText>
      <AppText variant="label" style={styles.value}>
        {value}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.three },
  value: { flexShrink: 1, textAlign: 'right' },
  invite: { gap: Spacing.two, alignItems: 'center', paddingVertical: Spacing.two },
});
