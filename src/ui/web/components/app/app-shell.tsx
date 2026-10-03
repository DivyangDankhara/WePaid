import Link from "next/link";
import { PlusIcon } from "lucide-react";
import { AppLifecycle } from "@/ui/web/components/app/app-lifecycle";
import { Logo } from "@/ui/web/components/app/logo";
import { BottomTabs, SidebarAddButton, SidebarNav } from "@/ui/web/components/app/nav";
import { UserMenu } from "@/ui/web/components/app/user-menu";
import { Button } from "@/ui/web/components/ui/button";

/** Horizontal padding that also clears a landscape notch (installed PWA, viewport-fit=cover). */
const gutter = "pr-[max(1rem,var(--safe-right))] pl-[max(1rem,var(--safe-left))] lg:px-8";

export function AppShell({
  householdName,
  member,
  email,
  friendRequests = 0,
  children,
}: {
  householdName: string;
  member: { displayName: string; color: string };
  email: string;
  /** Pending incoming friend requests, shown as a badge on Friends. */
  friendRequests?: number;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-dvh w-full">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-[calc(var(--safe-top)+0.5rem)] focus:left-[max(0.5rem,var(--safe-left))] focus:z-50 focus:rounded-lg focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:shadow-md focus:ring-1 focus:ring-foreground/10"
      >
        Skip to content
      </a>
      <AppLifecycle />

      {/* Desktop sidebar: the only place the household name appears on wide screens. */}
      <div className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r bg-sidebar px-3 py-4 lg:flex">
        <Link href="/home" className="rounded-lg px-3 py-1">
          <Logo />
        </Link>
        <div className="mt-1 truncate px-3 text-xs text-muted-foreground">{householdName}</div>
        <div className="mt-6 flex-1">
          <SidebarNav friendRequests={friendRequests} />
        </div>
        <SidebarAddButton />
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* The header grows by the status-bar inset instead of squeezing its content into it. */}
        <header className="sticky top-0 z-30 border-b bg-background/90 pt-(--safe-top) backdrop-blur supports-[backdrop-filter]:bg-background/75 lg:border-b-0 lg:bg-transparent lg:backdrop-blur-none">
          {/* Same column as <main>, so on wide screens the avatar lines up with the content's edge. */}
          <div className={`mx-auto flex h-14 w-full max-w-5xl items-center gap-3 ${gutter}`}>
            <Link href="/home" className="inline-flex min-h-11 items-center rounded-lg lg:hidden">
              <Logo />
            </Link>
            <div className="ml-auto flex items-center gap-2">
              <Button render={<Link href="/expenses/new" />} size="sm" className="hidden md:inline-flex lg:hidden">
                <PlusIcon data-icon="inline-start" /> Add
              </Button>
              <UserMenu name={member.displayName} color={member.color} email={email} />
            </div>
          </div>
        </header>

        <main
          id="main-content"
          className={`mx-auto w-full max-w-5xl flex-1 pt-2 pb-[calc(5.5rem+var(--safe-bottom))] lg:pb-10 ${gutter}`}
        >
          {children}
        </main>
      </div>

      <BottomTabs friendRequests={friendRequests} />
    </div>
  );
}
