import { Share } from 'react-native';

/** Hand the invite code to the phone's share sheet (WhatsApp, SMS…) with what to do with it. */
export function shareInvite(household: { name: string; inviteCode: string }) {
  return Share.share({
    message: `Join ${household.name} on WePaid: create an account, choose “Join your household” and enter ${household.inviteCode}`,
  });
}
