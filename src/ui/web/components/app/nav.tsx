"use client";

import { useEffect, useId } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  BoxesIcon,
  ChevronLeftIcon,
  HouseIcon,
  HousePlusIcon,
  PlusIcon,
  ReceiptTextIcon,
  SlidersHorizontalIcon,
  UsersIcon,
  UsersRoundIcon,
  WalletIcon,
} from "lucide-react";
import { cn } from "cn";
import { Logo } from "@/ui/web/components/app/logo";
import { inkOn } from "@/ui/web/components/app/member-avatar";
import {
  ADD_LABEL,
  ME_PAGE,
  activeTabFor,
  addHrefFor,
  backFor,
  type Back,
  createVisitLog,
  isFormPage,
  ledgerFor,
  sectionFor,
  stepsBack,
} from "@/ui/web/components/app/nav-routes";

/** One elevation for both "+" buttons (phone bar and desktop FAB): a dark shadow, never a white glow in dark mode. */
const ADD_ELEVATION = "shadow-lg shadow-black/20 dark:shadow-black/60";

type NavLink = {
  href: string;
  label: string;
  icon: typeof HouseIcon;
  /** Shorter text for the bottom bar (its slots are ~69px wide at 360px); `label` stays the accessible name. */
  short?: string;
};

const household: NavLink[] = [
  { href: "/home", label: "Home", icon: HouseIcon },
  { href: "/expenses", label: "Expenses", icon: ReceiptTextIcon },
  { href: "/items", label: "Items", icon: BoxesIcon },
  { href: "/people", label: "People", icon: UsersIcon },
];
// Your profile and Household settings sit in the account menu (user-menu.tsx), not in this list.

const personal: NavLink[] = [
  // One name for /me everywhere: the sidebar, the section tab, the page title and your page's row.
  // "Me" is the account hub (/account, the phone tab and the ⋯ menu), not this page.
  { href: "/me", label: "Your spending", icon: WalletIcon },
  { href: "/me/expenses", label: "My expenses", short: "Expenses", icon: ReceiptTextIcon },
  { href: "/me/categories", label: "Categories & budgets", icon: SlidersHorizontalIcon },
];

const friends: NavLink[] = [{ href: "/friends", label: "Friends", icon: UsersRoundIcon }];

/** Numbers the shell knows about, shown as badges on their nav items. */
export type NavCounts = {
  /** Pending incoming friend requests (Friends). */
  friendRequests?: number;
};

type Badge = { count: number; label: string };

function badgeFor(href: string, counts: NavCounts): Badge | null {
  const n = href === "/friends" ? (counts.friendRequests ?? 0) : 0;
  if (n <= 0) return null;
  return { count: n, label: `${n} friend request${n === 1 ? "" : "s"}` };
}

/** Visual count; the link carries the words for screen readers. */
function CountBadge({ count, className }: { count: number; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary px-1 text-xs leading-none font-semibold text-primary-foreground tabular-nums",
        className,
      )}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

function isActive(pathname: string, href: string, siblings: NavLink[]) {
  if (pathname === href) return true;
  // Prefix match, but let a more specific sibling win (/me vs /me/expenses).
  if (!pathname.startsWith(href + "/")) return false;
  return !siblings.some((s) => s.href !== href && s.href.length > href.length && pathname.startsWith(s.href));
}

function NavGroup({
  title,
  label,
  links,
  pathname,
  counts,
}: {
  /** Visible group heading. */
  title?: string;
  /** Name for assistive tech when the group has no visible heading. */
  label?: string;
  links: NavLink[];
  pathname: string;
  counts: NavCounts;
}) {
  const titleId = useId();
  return (
    <div role="group" aria-labelledby={title ? titleId : undefined} aria-label={title ? undefined : label}>
      {title ? (
        <div id={titleId} className="px-3 pb-1 text-xs font-semibold text-muted-foreground">
          {title}
        </div>
      ) : null}
      <ul className="flex flex-col gap-1">
        {links.map(({ href, label: text, icon: Icon }) => {
          const active = isActive(pathname, href, links);
          const badge = badgeFor(href, counts);
          return (
            <li key={href}>
              <Link
                href={href}
                // "page" only for the page itself; a section's link while you are deeper in it is "true".
                aria-current={pathname === href ? "page" : active ? "true" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors touch:min-h-11",
                  // The page you are on: a jamun-tinted row in jamun ink, with its icon filled in.
                  active ? "bg-sidebar-accent font-semibold text-brand-ink" : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
                )}
              >
                <Icon className="size-4" />
                {text}
                {badge ? (
                  <>
                    <CountBadge count={badge.count} className="ml-auto" />
                    <span className="sr-only">, {badge.label}</span>
                  </>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Where the household's place in the nav leads when you are in none: start one or join with a code. */
const noHousehold: NavLink = { href: "/onboarding", label: "Start or join a household", short: "Household", icon: HousePlusIcon };

export function SidebarNav({ friendRequests = 0, hasHousehold = true }: NavCounts & { hasHousehold?: boolean } = {}) {
  const pathname = usePathname();
  const counts = { friendRequests };
  return (
    <nav aria-label="Main" className="flex flex-col gap-6">
      <NavGroup label="Household" links={hasHousehold ? household : [noHousehold]} pathname={pathname} counts={counts} />
      <NavGroup title="Personal" links={personal} pathname={pathname} counts={counts} />
      <NavGroup title="Shared with friends" links={friends} pathname={pathname} counts={counts} />
    </nav>
  );
}

const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function TabLink({
  tab,
  pathname,
  active,
  badge,
  icon,
}: {
  tab: NavLink;
  pathname: string;
  active: boolean;
  badge: Badge | null;
  /** Drawn instead of `tab.icon` (the Me tab shows you). */
  icon?: React.ReactNode;
}) {
  const Icon = tab.icon;
  const here = pathname === tab.href;
  return (
    <Link
      href={tab.href}
      // "page" on the tab's own page; "true" on the other pages it lights up for (Items and People under Home).
      aria-current={here ? "page" : active ? "true" : undefined}
      aria-label={tab.short ? tab.label : undefined}
      onClick={(event) => {
        // Tapping the tab you are on takes you back to the top, as in native apps.
        if (!here) return;
        event.preventDefault();
        window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
      }}
      className={cn(
        "flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 py-2 text-xs leading-4 font-medium whitespace-nowrap",
        active ? "font-semibold text-brand-ink" : "text-muted-foreground",
      )}
    >
      <span className="relative">
        {icon ?? <Icon className={cn("size-5", active && "stroke-[2.25]")} />}
        {badge ? <CountBadge count={badge.count} className="absolute -top-2 left-3 ring-2 ring-background" /> : null}
      </span>
      {tab.short ?? tab.label}
      {badge ? <span className="sr-only">, {badge.label}</span> : null}
    </Link>
  );
}

/** The signed-in member, drawn on the Me tab. */
type Me = { name: string; color: string };

/** The Me tab's icon: your colour and initial, the size of the other tabs' icons; ringed when it is the current tab. */
function MeIcon({ me, active }: { me: Me; active: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex size-5 items-center justify-center rounded-full text-xs leading-none font-semibold",
        active && "ring-2 ring-primary ring-offset-2 ring-offset-card",
      )}
      style={{ backgroundColor: me.color, color: inkOn(me.color) }}
    >
      {me.name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

/**
 * Phones and tablets: Home · Expenses · [+] · Friends · Me. The Expenses slot is My expenses inside the
 * personal section, and "+" adds to the ledger you are in. Items and People are Home's section tabs; Me
 * opens your page (your profile, your money, Household settings, theme, sign-out). The bar is 3.5rem tall
 * plus the home-indicator inset (sticky form footers sit above it).
 */
export function BottomTabs({ friendRequests = 0, me, hasHousehold = true }: NavCounts & { me: Me; hasHousehold?: boolean }) {
  const pathname = usePathname();
  const ledger = ledgerFor(pathname, hasHousehold);
  const current = activeTabFor(pathname);
  const counts = { friendRequests };
  const mePage: NavLink = { href: ME_PAGE, label: "Me", icon: personal[0].icon };
  // In no household, Home's slot starts or joins one and the Expenses slot is always My expenses.
  const left: NavLink[] = hasHousehold
    ? [household[0], ledger === "personal" ? personal[1] : household[1]]
    : [noHousehold, personal[1]];
  const right: NavLink[] = [friends[0], mePage];
  const tab = (t: NavLink) => (
    <TabLink
      key={t.href}
      tab={t}
      pathname={pathname}
      active={current === t.href}
      badge={badgeFor(t.href, counts)}
      icon={t === mePage ? <MeIcon me={me} active={current === t.href} /> : undefined}
    />
  );
  return (
    <nav
      aria-label="Main"
      // On a short (landscape) phone a form needs the room: the bar steps aside there, as the desktop
      // Add button does on form pages; the form's own Save row stays.
      className={cn(
        "fixed inset-x-0 bottom-0 z-40 border-t bg-card/92 pr-(--safe-right) pb-(--safe-bottom) pl-(--safe-left) backdrop-blur supports-[backdrop-filter]:bg-card/80 lg:hidden",
        isFormPage(pathname) && "[@media(max-height:500px)]:hidden",
      )}
    >
      <div className="mx-auto flex h-14 max-w-lg items-stretch px-2">
        {left.map(tab)}
        <div className="flex flex-1 items-center justify-center">
          <Link
            href={addHrefFor(pathname, hasHousehold)}
            aria-label={ADD_LABEL[ledger]}
            // On a form page the sticky Save row sits right on the bar, so the "+" stays inside it
            // instead of rising over the row's buttons.
            className={cn(
              "inline-flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground ring-4 ring-background/75 transition-transform active:scale-95", ADD_ELEVATION,
              isFormPage(pathname) ? "size-10 shadow-none ring-0" : "-mt-6",
            )}
          >
            <PlusIcon className="size-6" strokeWidth={2.5} />
          </Link>
        </div>
        {right.map(tab)}
      </div>
    </nav>
  );
}

/** Phones and tablets: the pages of the section you are in, at the top of its pages (the sidebar shows them on desktop). */
export function SectionTabs() {
  const pathname = usePathname();
  const section = sectionFor(pathname);
  if (!section) return null;
  return (
    <nav aria-label={section.label} className="mt-2 lg:hidden">
      <ul className={cn("grid gap-1 rounded-xl bg-muted p-1", section.links.length === 4 ? "grid-cols-4" : "grid-cols-3")}>
        {section.links.map((link) => {
          const active = link.href === pathname;
          return (
            <li key={link.href} className="min-w-0">
              <Link
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-9 items-center justify-center rounded-lg px-1 text-sm font-medium whitespace-nowrap transition-colors touch:min-h-11",
                  active ? "bg-card font-semibold text-brand-ink ring-1 ring-input" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {link.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** This browser tab's visits, so the back button knows what stepping back would land on. */
const visits = createVisitLog();

/** Set by the browser's back/forward (popstate), read by the next recorded visit. */
let poppedHistory = false;
if (typeof window !== "undefined") window.addEventListener("popstate", () => (poppedHistory = true));

/**
 * Phones and tablets: the start of the top bar. On top-level pages, the brand and household (as at the
 * top of the sidebar); deeper in, a back button, because an installed iPhone app has no browser back.
 */
/** Where this page's back button leads, or null on a top-level page. */
function usePageBack() {
  const pathname = usePathname();
  const search = useSearchParams();
  // Opened with filters from another page: a drill-down, which gets a way back (see backFor). The log
  // records this page after rendering, so until then the page before it is the log's last entry.
  const before = visits.current() === pathname ? visits.previous() : visits.current();
  const drilledIn = search.size > 0 && before !== undefined && before !== pathname;
  return backFor(pathname, { drilledIn });
}

function BackLink({ back, className }: { back: Back; className?: string }) {
  const router = useRouter();
  return (
    <Link
      href={back.href}
      aria-label={back.mode === "up" ? `Back to ${back.label}` : undefined}
      onClick={(event) => {
        // Step back through history when that lands where the button promises, so the list keeps its scroll.
        if (!stepsBack(back, visits.previous())) return;
        event.preventDefault();
        router.back();
      }}
      className={cn("-ml-2 inline-flex min-h-11 items-center gap-0.5 rounded-lg pr-3 pl-1 text-sm font-medium transition-colors hover:bg-muted", className)}
    >
      <ChevronLeftIcon className="size-5" />
      {back.label}
    </Link>
  );
}

/** Desktop: the same way back, above the page (the phone header that carries it is hidden there). */
export function DesktopBack() {
  const back = usePageBack();
  return back ? <BackLink back={back} className="-mt-4 mb-2 min-h-9 self-start" /> : null;
}

export function TopBarStart({ householdName }: { householdName: string | null }) {
  const pathname = usePathname();
  useEffect(() => {
    visits.record(pathname, { back: poppedHistory });
    poppedHistory = false;
  }, [pathname]);

  const back = usePageBack();
  if (!back) {
    return (
      <Link href={householdName === null ? "/me" : "/home"} className="flex min-h-11 min-w-0 items-center gap-2.5 rounded-lg">
        <Logo withText={false} />
        <span className="min-w-0 leading-tight">
          <span className="block font-semibold tracking-tight">WePaid</span>
          <span className="block truncate text-xs text-muted-foreground" title={householdName ?? "No household"}>{householdName ?? "No household"}</span>
        </span>
      </Link>
    );
  }
  return <BackLink back={back} />;
}

/**
 * Desktop: the add button floats at the bottom right, over the page, and follows the ledger you are
 * in. Phones and tablets have the round "+" in the middle of the tab bar instead. Form pages hide it.
 */
export function AddFab({ hasHousehold = true }: { hasHousehold?: boolean }) {
  const pathname = usePathname();
  if (isFormPage(pathname)) return null;
  return (
    <Link
      href={addHrefFor(pathname, hasHousehold)}
      className={cn("fixed right-[max(2rem,var(--safe-right))] bottom-[max(2rem,var(--safe-bottom))] z-40 hidden h-12 items-center gap-2 rounded-full bg-primary pr-5 pl-4 text-sm font-semibold text-primary-foreground transition-[transform,background-color] hover:-translate-y-0.5 hover:bg-primary/90 active:translate-y-0 lg:inline-flex", ADD_ELEVATION)}
    >
      <PlusIcon className="size-5" strokeWidth={2.5} /> {ADD_LABEL[ledgerFor(pathname, hasHousehold)]}
    </Link>
  );
}
