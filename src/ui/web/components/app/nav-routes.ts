/**
 * What the app's navigation knows about its routes: which ledger a page belongs to, which bottom-bar
 * tab it lights up, which pages are forms, and where a page's back button leads. Plain functions, so
 * they can be tested without rendering (nav.tsx draws them).
 *
 * Phones and tablets have no drawer: the bottom bar keeps the busiest pages (Home · Expenses · + ·
 * Friends · Me), and a sidebar group's pages are the section tabs at the top of that section, in the
 * sidebar's order. The Me tab opens your page (/account): your profile, your own money, Household
 * settings, theme and sign-out, which desktop keeps in the sidebar's account menu.
 */

export type Ledger = "household" | "personal" | "friends";

/** The Me tab's page on phones: everything in the desktop account menu, plus your own money. */
export const ME_PAGE = "/account";

const inSection = (pathname: string, root: string) => pathname === root || pathname.startsWith(root + "/");

/**
 * Which of the three ledgers the current page belongs to. Your page counts as personal (it holds your
 * money). With no household there is no household ledger: the account pages add to your own.
 */
export function ledgerFor(pathname: string, hasHousehold = true): Ledger {
  if (inSection(pathname, "/me") || pathname === ME_PAGE) return "personal";
  if (inSection(pathname, "/friends")) return "friends";
  return hasHousehold ? "household" : "personal";
}

/** Friend pages that are not a person: /friends/new, /friends/groups/…, /friends/expenses/…, /friends/requests. */
const NOT_A_FRIEND = new Set(["new", "groups", "expenses", "requests"]);

/**
 * The "+" adds to whichever ledger you are looking at, and to the thing you are looking at: on an
 * item it is an expense for that item, on a person or a group a shared expense with them.
 */
export function addHrefFor(pathname: string, hasHousehold = true) {
  const ledger = ledgerFor(pathname, hasHousehold);
  const [first, second, third] = pathname.split("/").filter(Boolean);
  if (ledger === "friends") {
    if (second === "groups" && third && third !== "new") return `/friends/new?group=${third}`;
    if (second && !third && !NOT_A_FRIEND.has(second)) return `/friends/new?with=${second}`;
    return "/friends/new";
  }
  if (ledger === "household" && first === "items" && second && second !== "new" && !third) return `/expenses/new?item=${second}`;
  return ledger === "personal" ? "/me/expenses/new" : "/expenses/new";
}

export const ADD_LABEL = { household: "Add expense", personal: "Add personal expense", friends: "Add shared expense" } as const;

/** Pages that are a form: the "+" steps aside there (their submit row sits where it would be). */
const FORM_PAGES = [/^\/expenses\/new$/, /^\/me\/expenses\/new$/, /^\/friends\/new$/, /^\/friends\/groups\/new$/, /^\/items\/new$/, /^\/items\/[^/]+\/edit$/];
export const isFormPage = (pathname: string) => FORM_PAGES.some((page) => page.test(pathname));

/** The account pages, opened from your page (or the desktop account menu). */
const ACCOUNT_PAGES = new Set(["/settings", "/profile"]);

/**
 * The bottom-bar tab a page lights up: its own tab; Home for the household pages without one (Items,
 * People); Me for your page, the account pages and the personal pages. Inside the personal section the
 * bar's Expenses slot is My expenses, so My expenses lights that slot instead.
 */
export function activeTabFor(pathname: string): string {
  if (inSection(pathname, "/me/expenses")) return "/me/expenses";
  if (inSection(pathname, "/me") || pathname === ME_PAGE || ACCOUNT_PAGES.has(pathname)) return ME_PAGE;
  return ["/friends", "/expenses"].find((root) => inSection(pathname, root)) ?? "/home";
}

/** A sidebar group's pages as section tabs; shorter labels than the sidebar's, so they fit side by side at 360px. */
export const SECTIONS = [
  {
    label: "Household",
    links: [
      { href: "/home", label: "Overview" },
      { href: "/expenses", label: "Expenses" },
      { href: "/items", label: "Items" },
      { href: "/people", label: "People" },
    ],
  },
  {
    label: "Personal",
    links: [
      { href: "/me", label: "Spending" },
      { href: "/me/expenses", label: "My expenses" },
      { href: "/me/categories", label: "Budgets" },
    ],
  },
];

/** The section whose tabs a page shows: only its own pages, not the detail pages below them. */
export const sectionFor = (pathname: string) => SECTIONS.find((s) => s.links.some((link) => link.href === pathname));

export type Back = { href: string; label: string; mode: "up" | "back" };

/**
 * Where a page's back button leads. Detail pages go up to their list ("up"); forms return to wherever
 * they were opened from ("back"), or to `href` when there is nowhere to return to. The personal and
 * account pages sit under your page, so they go up to it. Top-level pages (Home's section tabs,
 * Friends, your page) have none.
 */
export function backFor(pathname: string, { drilledIn = false }: { drilledIn?: boolean } = {}): Back | null {
  // A list opened filtered from another page (an item's label, a person on Home, a category on Your
  // spending) is a drill-down even though it is a tab's root: offer the way back to where it came from.
  if (drilledIn && pathname === "/expenses") return { href: "/home", label: "Back", mode: "back" };
  if (drilledIn && pathname === "/me/expenses") return { href: "/me", label: "Back", mode: "back" };
  const section = sectionFor(pathname);
  if (pathname === "/friends" || pathname === ME_PAGE || section?.label === "Household") return null;
  if (section || ACCOUNT_PAGES.has(pathname)) return { href: ME_PAGE, label: "Me", mode: "up" };
  const [first, second, third] = pathname.split("/").filter(Boolean);
  if (isFormPage(pathname)) {
    const href = third === "edit" ? `/items/${second}` : first === "friends" ? "/friends" : pathname.replace(/\/new$/, "");
    return { href, label: "Back", mode: "back" };
  }
  if (first === "items") return { href: "/items", label: "Items", mode: "up" };
  // A shared expense is opened from a person or a group as often as from Friends: go back there.
  if (first === "friends" && second === "expenses") return { href: "/friends", label: "Back", mode: "back" };
  if (first === "friends") return { href: "/friends", label: "Friends", mode: "up" };
  return { href: "/home", label: "Home", mode: "up" };
}

/**
 * Whether the back button should step back through history instead of following its link: only when
 * that lands where it promises. A form that saves pushes the page it leads to, so the page before a
 * detail page can be the form you just submitted; going up to the list is right then.
 */
export const stepsBack = (back: Back, previous: string | undefined) =>
  back.mode === "back" ? previous !== undefined : previous === back.href;

/** The pages visited in a browser tab, oldest first; only the one before the current page is used. */
export function createVisitLog() {
  const visited: string[] = [];
  return {
    /**
     * `back` is true only for a real step back through history (a `popstate`). Every other
     * navigation is a new visit, even to a page already in the log: a form that saves *pushes* the
     * page it came from, and treating that as a step back would make "previous" skip the form that
     * is really the entry behind it in the browser's history.
     */
    record(pathname: string, { back = false }: { back?: boolean } = {}) {
      if (visited.at(-1) === pathname) return;
      if (back && visited.at(-2) === pathname) visited.pop();
      else visited.push(pathname);
    },
    previous: () => visited.at(-2),
    current: () => visited.at(-1),
  };
}
