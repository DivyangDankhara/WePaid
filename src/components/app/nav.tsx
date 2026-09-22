"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BoxesIcon,
  HouseIcon,
  PlusIcon,
  ReceiptTextIcon,
  SettingsIcon,
  SlidersHorizontalIcon,
  UsersIcon,
  WalletIcon,
} from "lucide-react";
import { cn } from "cn";

type NavLink = { href: string; label: string; icon: typeof HouseIcon };

const household: NavLink[] = [
  { href: "/home", label: "Home", icon: HouseIcon },
  { href: "/expenses", label: "Expenses", icon: ReceiptTextIcon },
  { href: "/items", label: "Items", icon: BoxesIcon },
  { href: "/people", label: "People", icon: UsersIcon },
  { href: "/settings", label: "Household", icon: SettingsIcon },
];

const personal: NavLink[] = [
  { href: "/me", label: "Me", icon: WalletIcon },
  { href: "/me/expenses", label: "My expenses", icon: ReceiptTextIcon },
  { href: "/me/categories", label: "Categories & budgets", icon: SlidersHorizontalIcon },
];

function isActive(pathname: string, href: string, siblings: NavLink[]) {
  if (pathname === href) return true;
  // Prefix match, but let a more specific sibling win (/me vs /me/expenses).
  if (!pathname.startsWith(href + "/")) return false;
  return !siblings.some((s) => s.href !== href && s.href.length > href.length && pathname.startsWith(s.href));
}

/** The "+" should add to whichever ledger you are looking at. */
export function addHrefFor(pathname: string) {
  return pathname === "/me" || pathname.startsWith("/me/") ? "/me/expenses/new" : "/expenses/new";
}

function NavGroup({ title, links, pathname }: { title?: string; links: NavLink[]; pathname: string }) {
  return (
    <div>
      {title ? <div className="px-3 pb-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{title}</div> : null}
      <nav className="flex flex-col gap-1">
        {links.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href, links);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                active ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
              )}
            >
              <Icon className="size-4" />
              {label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

export function SidebarNav() {
  const pathname = usePathname();
  return (
    <div className="flex flex-col gap-6">
      <NavGroup links={household} pathname={pathname} />
      <NavGroup title="Personal" links={personal} pathname={pathname} />
    </div>
  );
}

function TabLink({ tab, active }: { tab: NavLink; active: boolean }) {
  const Icon = tab.icon;
  return (
    <Link
      href={tab.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium",
        active ? "text-foreground" : "text-muted-foreground",
      )}
    >
      <Icon className={cn("size-5", active && "stroke-[2.25]")} />
      {tab.label}
    </Link>
  );
}

/** Mobile: Home · Expenses · [+] · Me · People. Items and Household live behind Home / the menu. */
export function BottomTabs() {
  const pathname = usePathname();
  const inPersonal = addHrefFor(pathname) === "/me/expenses/new";
  const left: NavLink[] = [household[0], inPersonal ? personal[1] : household[1]];
  const right: NavLink[] = [personal[0], household[3]];
  const all = [...left, ...right];
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75 lg:hidden"
      style={{ paddingBottom: "var(--safe-bottom)" }}
    >
      <div className="mx-auto flex h-14 max-w-lg items-stretch px-2">
        {left.map((t) => (
          <TabLink key={t.href} tab={t} active={isActive(pathname, t.href, all)} />
        ))}
        <div className="flex flex-1 items-center justify-center">
          <Link
            href={addHrefFor(pathname)}
            aria-label={inPersonal ? "Add personal expense" : "Add expense"}
            className="-mt-6 inline-flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg ring-4 ring-background transition-transform active:scale-95"
          >
            <PlusIcon className="size-6" strokeWidth={2.5} />
          </Link>
        </div>
        {right.map((t) => (
          <TabLink key={t.href} tab={t} active={isActive(pathname, t.href, all)} />
        ))}
      </div>
    </nav>
  );
}

/** Desktop sidebar button that follows the current ledger. */
export function SidebarAddButton() {
  const pathname = usePathname();
  const inPersonal = addHrefFor(pathname) === "/me/expenses/new";
  return (
    <Link
      href={addHrefFor(pathname)}
      className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/80"
    >
      <PlusIcon className="size-4" /> {inPersonal ? "Add personal expense" : "Add expense"}
    </Link>
  );
}
