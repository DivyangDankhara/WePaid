import { Alert, Platform, Share } from 'react-native';

/**
 * Hand the invite code to the phone's share sheet (WhatsApp, SMS…) with what to do with it.
 * Never throws: a browser without a share sheet (the web preview on a desktop) copies the message
 * instead, and a share sheet that fails says so.
 */
export async function shareInvite(household: { name: string; inviteCode: string }): Promise<void> {
  const message = `Join ${household.name} on WePaid: create an account, choose “Join your household” and enter ${household.inviteCode}`;
  try {
    await Share.share({ message });
  } catch {
    if (Platform.OS === 'web') {
      const copied = await globalThis.navigator?.clipboard?.writeText(message).then(
        () => true,
        () => false,
      );
      globalThis.alert?.(copied ? 'Invite copied. Paste it into a message to your household.' : `Send your household this code: ${household.inviteCode}`);
      return;
    }
    Alert.alert("Couldn't open sharing", `Send your household this code: ${household.inviteCode}`);
  }
}
