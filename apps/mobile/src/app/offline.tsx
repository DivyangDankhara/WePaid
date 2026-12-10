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
  // When "Try again" last failed: without it a failed retry changed nothing on screen.
  const [triedAt, setTriedAt] = useState<string | null>(null);
  const heading = unreachable ? "Can't reach WePaid" : 'WePaid had a problem';
  // The heading already says "Can't reach WePaid"; the body gives only the rest of the sentence.
  const body = (problem ?? 'Check your connection and try again.').replace(/^Can't reach WePaid\.\s*/, '');

  return (
    <Screen topInset>
      <View style={styles.body}>
        <AppText variant="title" accessibilityRole="header">
          {triedAt && unreachable ? "Still can't reach WePaid" : heading}
        </AppText>
        <AppText variant="muted">{body}</AppText>
        {triedAt ? (
          <AppText variant="caption" aria-live="polite">
            Tried again at {triedAt}
          </AppText>
        ) : null}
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
          // Still here (the screen goes away once WePaid answers): say that the try happened.
          setTriedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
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
