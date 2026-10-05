"use client";

import { useId } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BoxesIcon,
  HouseIcon,
  PlusIcon,
  ReceiptTextIcon,
  SlidersHorizontalIcon,
  UsersIcon,
  UsersRoundIcon,
  WalletIcon,
} from "lucide-react";
import { cn } from "cn";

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
  { href: "/me", label: "Me", icon: WalletIcon },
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

const inSection = (pathname: string, root: string) => pathname === root || pathname.startsWith(root + "/");

/** Which of the three ledgers the current page belongs to. */
export function ledgerFor(pathname: string): "household" | "personal" | "friends" {
  if (inSection(pathname, "/me")) return "personal";
  if (inSection(pathname, "/friends")) return "friends";
  return "household";
}

/** The "+" should add to whichever ledger you are looking at. */
export function addHrefFor(pathname: string) {
  const ledger = ledgerFor(pathname);
  return ledger === "personal" ? "/me/expenses/new" : ledger === "friends" ? "/friends/new" : "/expenses/new";
}

const ADD_LABEL = { household: "Add expense", personal: "Add personal expense", friends: "Add shared expense" } as const;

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
        <div id={titleId} className="px-3 pb-1.5 text-xs font-medium tracking-wide text-muted-foreground uppercase">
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
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors touch:min-h-11",
                  active ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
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

export function SidebarNav({ friendRequests = 0 }: NavCounts = {}) {
  const pathname = usePathname();
  const counts = { friendRequests };
  return (
    <nav aria-label="Main" className="flex flex-col gap-6">
      <NavGroup label="Household" links={household} pathname={pathname} counts={counts} />
      <NavGroup title="Personal" links={personal} pathname={pathname} counts={counts} />
      <NavGroup title="Shared with friends" links={friends} pathname={pathname} counts={counts} />
    </nav>
  );
}

function TabLink({ tab, active, badge }: { tab: NavLink; active: boolean; badge: Badge | null }) {
  const Icon = tab.icon;
  return (
    <Link
      href={tab.href}
      aria-current={active ? "page" : undefined}
      aria-label={tab.short ? tab.label : undefined}
      className={cn(
        "flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 py-2 text-xs leading-4 font-medium whitespace-nowrap",
        active ? "text-foreground" : "text-muted-foreground",
      )}
    >
      <span className="relative">
        <Icon className={cn("size-5", active && "stroke-[2.25]")} />
        {badge ? <CountBadge count={badge.count} className="absolute -top-2 left-3 ring-2 ring-background" /> : null}
      </span>
      {tab.short ?? tab.label}
      {badge ? <span className="sr-only">, {badge.label}</span> : null}
    </Link>
  );
}

/**
 * Mobile: Home · Expenses · [+] · Friends · Me — one slot per ledger. Items,
 * People and Household settings live behind Home and the menu. The bar is
 * 3.5rem tall plus the home-indicator inset (sticky form footers sit above it).
 */
export function BottomTabs({ friendRequests = 0 }: NavCounts = {}) {
  const pathname = usePathname();
  const ledger = ledgerFor(pathname);
  const counts = { friendRequests };
  const left: NavLink[] = [household[0], ledger === "personal" ? personal[1] : household[1]];
  const right: NavLink[] = [friends[0], personal[0]];
  const all = [...left, ...right];
  const tab = (t: NavLink) => <TabLink key={t.href} tab={t} active={isActive(pathname, t.href, all)} badge={badgeFor(t.href, counts)} />;
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/90 pr-(--safe-right) pb-(--safe-bottom) pl-(--safe-left) backdrop-blur supports-[backdrop-filter]:bg-background/75 lg:hidden"
    >
      <div className="mx-auto flex h-14 max-w-lg items-stretch px-2">
        {left.map(tab)}
        <div className="flex flex-1 items-center justify-center">
          <Link
            href={addHrefFor(pathname)}
            aria-label={ADD_LABEL[ledger]}
            className="-mt-6 inline-flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg ring-4 ring-background transition-transform active:scale-95"
          >
            <PlusIcon className="size-6" strokeWidth={2.5} />
          </Link>
        </div>
        {right.map(tab)}
      </div>
    </nav>
  );
}

/**
 * Desktop: the add button floats at the bottom right, over the page, and follows the ledger you are
 * in. Phones and tablets use the bottom bar's centre "+" instead. Hidden on the add forms themselves.
 */
export function AddFab() {
  const pathname = usePathname();
  const href = addHrefFor(pathname);
  if (pathname === href) return null;
  return (
    <Link
      href={href}
      className="fixed right-[max(2rem,var(--safe-right))] bottom-[max(2rem,var(--safe-bottom))] z-40 hidden h-12 items-center gap-2 rounded-full bg-primary pr-5 pl-4 text-sm font-semibold text-primary-foreground shadow-lg shadow-foreground/15 ring-1 ring-foreground/5 transition-[transform,background-color] hover:-translate-y-0.5 hover:bg-primary/90 active:translate-y-0 lg:inline-flex"
    >
      <PlusIcon className="size-5" strokeWidth={2.5} /> {ADD_LABEL[ledgerFor(pathname)]}
    </Link>
  );
}
