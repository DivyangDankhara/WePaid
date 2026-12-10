import { AppShell } from "@/ui/web/components/app/app-shell";
import { MEMBER_COLORS } from "@wepaid/core/domain/constants";
import { app } from "@/interface/app";
import { getMembership, requireUser } from "@/interface/web/session";

/**
 * The signed-in app. A household is optional here: your personal ledger and friends belong to you, so
 * they stay reachable after leaving a household. Household pages require one themselves
 * (`requireMember()` sends you to /onboarding).
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const m = await getMembership();
  // Only a badge: if the count can't be read, render the app without it rather than failing every page.
  const friendRequests = await app.friends.incomingRequestCount(user).catch((error: unknown) => {
    console.error("friend request count failed", error);
    return 0;
  });
  // Without a household you have no member name or colour: your account name and identity colour,
  // the same you have on shared expenses (it was the first palette colour here, another colour there).
  const me = m?.member
    ? { displayName: m.member.displayName, color: m.member.color }
    : await app.friends.self(user).then(
        (self) => ({ displayName: self.name, color: self.color }),
        () => ({ displayName: user.user.name, color: MEMBER_COLORS[0] }),
      );
  return (
    <AppShell householdName={m?.household?.name ?? null} member={me} email={user.user.email} friendRequests={friendRequests}>
      {children}
    </AppShell>
  );
}
