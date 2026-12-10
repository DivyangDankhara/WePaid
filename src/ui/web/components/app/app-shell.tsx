import Link from "next/link";
import { AppLifecycle } from "@/ui/web/components/app/app-lifecycle";
import { Logo } from "@/ui/web/components/app/logo";
import { AddFab, BottomTabs, DesktopBack, SectionTabs, SidebarNav, TopBarStart } from "@/ui/web/components/app/nav";
import { SidebarFooter } from "@/ui/web/components/app/sidebar-footer";

/** Horizontal padding that also clears a landscape notch (installed PWA, viewport-fit=cover). */
const gutter = "pr-[max(1rem,var(--safe-right))] pl-[max(1rem,var(--safe-left))] lg:px-8";

export function AppShell({
  householdName,
  member,
  email,
  friendRequests = 0,
  children,
}: {
  /** null when you are in no household: personal and friends still work, household pages lead to onboarding. */
  householdName: string | null;
  member: { displayName: string; color: string };
  email: string;
  /** Pending incoming friend requests, shown as a badge on Friends. */
  friendRequests?: number;
  children: React.ReactNode;
}) {
  const hasHousehold = householdName !== null;
  return (
    // The badge's count, for pages that know a fresher one (see SyncRequestBadge).
    <div className="flex min-h-dvh w-full" data-friend-requests={friendRequests}>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-[calc(var(--safe-top)+0.5rem)] focus:left-[max(0.5rem,var(--safe-left))] focus:z-50 focus:rounded-lg focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:shadow-md focus:ring-1 focus:ring-foreground/10"
      >
        Skip to content
      </a>
      <AppLifecycle />

      {/*
        Desktop sidebar, the only place the household name appears on wide screens. Three parts: the
        brand at the top, the nav in the middle (it scrolls by itself when the window is short), and
        the footer (profile, settings, theme, who is signed in), which never scrolls away.
      */}
      <div className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r bg-sidebar px-3 py-4 lg:flex">
        {/* A header, so the brand and household are in a landmark (the phone header is hidden here). */}
        <header className="shrink-0">
          <Link href={hasHousehold ? "/home" : "/me"} className="inline-flex rounded-lg px-3 py-1">
            <Logo />
          </Link>
          <div className="mt-1 truncate px-3 text-xs text-muted-foreground" title={householdName ?? "No household"}>{householdName ?? "No household"}</div>
        </header>
        <div className="-mx-3 mt-6 min-h-0 flex-1 overflow-y-auto px-3 pb-4">
          <SidebarNav friendRequests={friendRequests} hasHousehold={hasHousehold} />
        </div>
        <SidebarFooter name={member.displayName} color={member.color} email={email} hasHousehold={hasHousehold} />
      </div>

      {/* Fixed in a corner, but early in the Tab order: the page's main action, before the page itself. */}
      <AddFab hasHousehold={hasHousehold} />

      <div className="flex min-w-0 flex-1 flex-col">
        {/*
          Phones and tablets only: the brand and household, or a back button on deeper pages. The account
          is the Me tab's page. The header grows by the status-bar inset instead of squeezing its content into it.
        */}
        <header className="sticky top-0 z-30 border-b [@media(max-height:500px)]:static bg-background/90 pt-(--safe-top) backdrop-blur supports-[backdrop-filter]:bg-background/75 lg:hidden">
          <div className={`mx-auto flex h-14 w-full max-w-5xl items-center gap-3 ${gutter}`}>
            <TopBarStart householdName={householdName} />
          </div>
        </header>

        {/* Bottom padding clears the phone tab bar, and on desktop the floating add button. */}
        <main
          id="main-content"
          className={`mx-auto w-full max-w-5xl flex-1 2xl:max-w-6xl pt-2 pb-[calc(5.5rem+var(--safe-bottom))] lg:pt-8 lg:pb-28 ${gutter}`}
        >
          {/* Desktop's way back (on phones it is in the header); visible from lg, where that header is hidden. */}
          <div className="hidden lg:flex">
            <DesktopBack />
          </div>
          <SectionTabs />
          {children}
        </main>
      </div>

      <BottomTabs friendRequests={friendRequests} hasHousehold={hasHousehold} me={{ name: member.displayName, color: member.color }} />
    </div>
  );
}
