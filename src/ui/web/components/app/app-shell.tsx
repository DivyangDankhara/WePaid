import Link from "next/link";
import { PlusIcon } from "lucide-react";
import { Logo } from "@/ui/web/components/app/logo";
import { BottomTabs, SidebarAddButton, SidebarNav } from "@/ui/web/components/app/nav";
import { UserMenu } from "@/ui/web/components/app/user-menu";
import { Button } from "@/ui/web/components/ui/button";

export function AppShell({
  householdName,
  member,
  email,
  children,
}: {
  householdName: string;
  member: { displayName: string; color: string };
  email: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-dvh w-full">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r bg-sidebar px-3 py-4 lg:flex">
        <Link href="/home" className="px-3 py-1">
          <Logo />
        </Link>
        <div className="mt-1 truncate px-3 text-xs text-muted-foreground">{householdName}</div>
        <div className="mt-6 flex-1">
          <SidebarNav />
        </div>
        <SidebarAddButton />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b bg-background/90 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/75 lg:border-b-0 lg:bg-transparent lg:px-8 lg:backdrop-blur-none"
          style={{ paddingTop: "var(--safe-top)" }}
        >
          <Link href="/home" className="lg:hidden">
            <Logo />
          </Link>
          <span className="hidden truncate text-sm text-muted-foreground lg:block">{householdName}</span>
          <div className="flex items-center gap-2">
            <Button render={<Link href="/expenses/new" />} size="sm" className="hidden md:inline-flex lg:hidden">
              <PlusIcon data-icon="inline-start" /> Add
            </Button>
            <UserMenu name={member.displayName} color={member.color} email={email} />
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-[calc(5.5rem+var(--safe-bottom))] pt-2 lg:px-8 lg:pb-10">
          {children}
        </main>
      </div>

      <BottomTabs />
    </div>
  );
}
