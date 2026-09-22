import { AppShell } from "@/components/app/app-shell";
import { requireMember } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { member, household, session } = await requireMember();
  return (
    <AppShell householdName={household.name} member={member} email={session.user.email}>
      {children}
    </AppShell>
  );
}
