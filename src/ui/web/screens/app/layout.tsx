import { AppShell } from "@/ui/web/components/app/app-shell";
import { app } from "@/interface/app";
import { requireMember } from "@/interface/web/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireMember();
  const { member, household, user } = ctx;
  // Only a badge: if the count can't be read, render the app without it rather than failing every page.
  const friendRequests = await app.friends.incomingRequestCount(ctx).catch((error: unknown) => {
    console.error("friend request count failed", error);
    return 0;
  });
  return (
    <AppShell householdName={household.name} member={member} email={user.email} friendRequests={friendRequests}>
      {children}
    </AppShell>
  );
}
