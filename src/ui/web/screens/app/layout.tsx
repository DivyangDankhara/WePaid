import { AppShell } from "@/ui/web/components/app/app-shell";
import { requireMember } from "@/interface/web/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { member, household, user } = await requireMember();
  return (
    <AppShell householdName={household.name} member={member} email={user.email}>
      {children}
    </AppShell>
  );
}
