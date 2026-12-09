import { describe, expect, it } from "vitest";
import { activeTabFor, addHrefFor, backFor, createVisitLog, isFormPage, sectionFor, stepsBack } from "@/ui/web/components/app/nav-routes";

const TOP_LEVEL = ["/home", "/expenses", "/items", "/people", "/friends", "/account"];
const UNDER_ME = ["/me", "/me/expenses", "/me/categories", "/profile", "/settings"];
const FORMS = ["/expenses/new", "/me/expenses/new", "/friends/new", "/friends/groups/new", "/items/new", "/items/i1/edit"];

describe("tabs and sections", () => {
  it("lights up a page's own tab, Home for Items and People, and Me for your page and what hangs off it", () => {
    expect(["/home", "/items", "/items/i1", "/items/i1/edit", "/items/new", "/people"].map(activeTabFor)).toEqual(Array(6).fill("/home"));
    expect(["/expenses", "/expenses/new"].map(activeTabFor)).toEqual(["/expenses", "/expenses"]);
    // In the personal section the bar's Expenses slot is My expenses.
    expect(["/me/expenses", "/me/expenses/new"].map(activeTabFor)).toEqual(["/me/expenses", "/me/expenses"]);
    expect(["/account", "/me", "/me/categories", "/profile", "/settings"].map(activeTabFor)).toEqual(Array(5).fill("/account"));
    expect(["/friends", "/friends/u1", "/friends/groups/g1", "/friends/expenses/e1"].map(activeTabFor)).toEqual(Array(4).fill("/friends"));
  });

  it("shows a section's tabs on its own pages only, not on the detail pages below them", () => {
    expect(sectionFor("/items")?.label).toBe("Household");
    expect(sectionFor("/me/categories")?.label).toBe("Personal");
    expect(sectionFor("/items/i1")).toBeUndefined();
    expect(sectionFor("/friends")).toBeUndefined();
  });

  it("adds to the ledger you are in; your page holds your money, so it adds a personal expense", () => {
    expect(addHrefFor("/items")).toBe("/expenses/new");
    expect(addHrefFor("/me/categories")).toBe("/me/expenses/new");
    expect(addHrefFor("/account")).toBe("/me/expenses/new");
    expect(addHrefFor("/settings")).toBe("/expenses/new");
    expect(addHrefFor("/friends")).toBe("/friends/new");
    expect(addHrefFor("/friends/expenses/e1")).toBe("/friends/new");
  });

  it("adds to the thing you are looking at: an item, a friend, a group", () => {
    expect(addHrefFor("/items/i1")).toBe("/expenses/new?item=i1");
    expect(addHrefFor("/friends/u1")).toBe("/friends/new?with=u1");
    expect(addHrefFor("/friends/groups/g1")).toBe("/friends/new?group=g1");
  });

  it("with no household, the household pages add to your own ledger", () => {
    expect(addHrefFor("/profile", false)).toBe("/me/expenses/new");
    expect(addHrefFor("/onboarding", false)).toBe("/me/expenses/new");
    expect(addHrefFor("/friends", false)).toBe("/friends/new");
  });
});

describe("isFormPage", () => {
  it("knows every form, and nothing else", () => {
    expect(FORMS.every(isFormPage)).toBe(true);
    expect([...TOP_LEVEL, ...UNDER_ME, "/items/i1", "/items/new-thing", "/friends/u1"].some(isFormPage)).toBe(false);
  });
});

describe("backFor", () => {
  it("gives top-level pages no back button", () => {
    for (const page of TOP_LEVEL) expect(backFor(page), page).toBeNull();
  });

  it("takes detail pages up to their list", () => {
    expect(backFor("/items/i1")).toEqual({ href: "/items", label: "Items", mode: "up" });
    expect(backFor("/friends/u1")).toEqual({ href: "/friends", label: "Friends", mode: "up" });
    expect(backFor("/friends/groups/g1")).toEqual({ href: "/friends", label: "Friends", mode: "up" });
    // A shared expense steps back to the person or group it was opened from (see below).
    expect(backFor("/friends/expenses/e1")).toEqual({ href: "/friends", label: "Back", mode: "back" });
  });

  it("takes your money and account pages up to your page", () => {
    for (const page of UNDER_ME) expect(backFor(page), page).toEqual({ href: "/account", label: "Me", mode: "up" });
  });

  it("returns forms to where they were opened, with a fallback for a fresh start", () => {
    expect(backFor("/expenses/new")).toEqual({ href: "/expenses", label: "Back", mode: "back" });
    expect(backFor("/me/expenses/new")).toEqual({ href: "/me/expenses", label: "Back", mode: "back" });
    expect(backFor("/friends/new")?.href).toBe("/friends");
    expect(backFor("/friends/groups/new")?.href).toBe("/friends");
    expect(backFor("/items/new")?.href).toBe("/items");
    expect(backFor("/items/i1/edit")).toEqual({ href: "/items/i1", label: "Back", mode: "back" });
  });

  it("gives a filtered list opened from another page a way back", () => {
    expect(backFor("/expenses", { drilledIn: true })).toEqual({ href: "/home", label: "Back", mode: "back" });
    expect(backFor("/me/expenses", { drilledIn: true })).toEqual({ href: "/me", label: "Back", mode: "back" });
    expect(backFor("/expenses")).toBeNull();
  });
});

describe("stepping back through history", () => {
  const visit = (...pages: string[]) => {
    const log = createVisitLog();
    pages.forEach((page) => log.record(page));
    return log;
  };

  it("steps back from a detail page to the list it was opened from, keeping the list's scroll", () => {
    const log = visit("/items", "/items/i1");
    expect(stepsBack(backFor("/items/i1")!, log.previous())).toBe(true);
  });

  it("goes up instead when the page before is the form that was just saved", () => {
    // + on Home, save: the form pushes the item's page.
    const log = visit("/home", "/expenses/new", "/items/i1");
    expect(log.previous()).toBe("/expenses/new");
    expect(stepsBack(backFor("/items/i1")!, log.previous())).toBe(false);
  });

  it("goes up when the detail page was opened from elsewhere, or directly", () => {
    expect(stepsBack(backFor("/items/i1")!, visit("/home", "/items/i1").previous())).toBe(false);
    expect(stepsBack(backFor("/items/i1")!, visit("/items/i1").previous())).toBe(false);
  });

  it("returns a form to wherever it was opened, and falls back on a fresh start", () => {
    expect(stepsBack(backFor("/expenses/new")!, visit("/people", "/expenses/new").previous())).toBe(true);
    expect(stepsBack(backFor("/expenses/new")!, visit("/expenses/new").previous())).toBe(false);
  });

  it("steps back to your page from a page opened on it, and goes up to it otherwise", () => {
    expect(stepsBack(backFor("/settings")!, visit("/account", "/settings").previous())).toBe(true);
    expect(stepsBack(backFor("/settings")!, visit("/profile", "/settings").previous())).toBe(false);
  });

  it("treats a save that pushes the page you came from as a new visit, not a step back", () => {
    // Items → an item → Edit → Save pushes the item again: history is /items, item, edit, item.
    const log = visit("/items", "/items/i1", "/items/i1/edit", "/items/i1");
    expect(log.previous()).toBe("/items/i1/edit");
    // So "< Items" goes up to the list instead of stepping back into the saved form.
    expect(stepsBack(backFor("/items/i1")!, log.previous())).toBe(false);
  });

  it("returns from a shared expense to the person or group it was opened from", () => {
    expect(backFor("/friends/expenses/e1")).toMatchObject({ href: "/friends", mode: "back" });
    expect(stepsBack(backFor("/friends/expenses/e1")!, visit("/friends/groups/g1", "/friends/expenses/e1").previous())).toBe(true);
    // Opened directly: up to Friends.
    expect(stepsBack(backFor("/friends/expenses/e1")!, visit("/friends/expenses/e1").previous())).toBe(false);
  });

  it("follows the browser's own back and forth", () => {
    const log = visit("/home", "/items", "/items/i1");
    log.record("/items", { back: true }); // the browser's back
    expect(log.previous()).toBe("/home");
    log.record("/items/i2"); // on to another item
    expect(log.previous()).toBe("/items");
    log.record("/items/i2"); // the same page again (a re-render) changes nothing
    expect(log.previous()).toBe("/items");
  });
});
