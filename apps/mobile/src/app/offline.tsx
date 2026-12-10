import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { AppText } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { serverUrl } from '@/lib/api';
import { useSession } from '@/lib/session';

/** WePaid could not be reached. The session is still there: this is not the sign-in screen. */
export default function OfflineScreen() {
  const { problem, unreachable = true, refresh, signOut } = useSession();
  const [busy, setBusy] = useState(false);

  return (
    <Screen topInset>
      <View style={styles.body}>
        <AppText variant="title" accessibilityRole="header">
          {unreachable ? "Can't reach WePaid" : 'WePaid had a problem'}
        </AppText>
        <AppText variant="muted">{problem ?? 'Check your connection and try again.'}</AppText>
        {__DEV__ ? (
          <AppText variant="caption" selectable>
            Server: {serverUrl()}. Is the web app running there (npm run dev), on the same Wi-Fi, and allowed through the PC’s firewall?
          </AppText>
        ) : null}
      </View>
      <Button
        title="Try again"
        loading={busy}
        onPress={async () => {
          setBusy(true);
          await refresh();
          setBusy(false);
        }}
      />
      <Button title="Sign out" variant="ghost" onPress={signOut} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: Spacing.two, marginTop: Spacing.six },
});
