import { expect, test } from "@playwright/test";

test("phone layout: bottom tabs with a centre +, section tabs, no horizontal scroll", async ({ page }) => {
  await page.goto("/home");

  // Home · Expenses · [+] · Friends · Me. No drawer, and no account dropdown: Me is a page.
  const tabs = page.getByRole("navigation", { name: "Main" });
  const slots = tabs.getByRole("link");
  await expect(slots).toHaveCount(5);
  await expect(slots.nth(0)).toHaveAccessibleName("Home");
  await expect(slots.nth(1)).toHaveAccessibleName("Expenses");
  await expect(slots.nth(2)).toHaveAccessibleName("Add expense");
  await expect(slots.nth(3)).toHaveAccessibleName(/^Friends/);
  await expect(slots.nth(4)).toHaveAccessibleName("Me");
  await expect(slots.nth(4)).toHaveAttribute("href", "/account");
  await expect(tabs.getByRole("link", { name: "Home", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("button", { name: "Account menu" })).toHaveCount(0);

  // A group's pages are tabs at the top of the section, in the sidebar's order.
  const household = page.getByRole("navigation", { name: "Household" });
  await expect(household.getByRole("link")).toHaveText(["Overview", "Expenses", "Items", "People"]);
  await household.getByRole("link", { name: "People" }).click();
  await expect(page).toHaveURL(/\/people$/);
  await expect(household.getByRole("link", { name: "People" })).toHaveAttribute("aria-current", "page");
  // People has no tab of its own, so Home lights up.
  await expect(tabs.getByRole("link", { name: "Home", exact: true })).toHaveAttribute("aria-current", "true");

  // Your money hangs off your page and keeps its own section tabs.
  await page.goto("/me");
  await expect(page.getByRole("navigation", { name: "Personal" }).getByRole("link")).toHaveText(["Overview", "My expenses", "Budgets"]);
  await expect(tabs.getByRole("link", { name: "Me", exact: true })).toHaveAttribute("aria-current", "true");

  // In the personal section the Expenses slot is My expenses, and "+" adds to the ledger you are in.
  await expect(tabs.getByRole("link", { name: "My expenses" })).toHaveAttribute("href", "/me/expenses");
  await expect(tabs.getByRole("link", { name: "Add personal expense" })).toHaveAttribute("href", "/me/expenses/new");
  await tabs.getByRole("link", { name: /^Friends/ }).click();
  await expect(tabs.getByRole("link", { name: "Add shared expense" })).toHaveAttribute("href", "/friends/new");

  for (const path of ["/home", "/expenses", "/items", "/people", "/account", "/settings", "/profile", "/expenses/new", "/me", "/me/expenses", "/me/categories", "/me/expenses/new", "/friends", "/friends/new", "/friends/groups/new"]) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${path} overflows horizontally by ${overflow}px`).toBeLessThanOrEqual(0);
  }

  // The add form's primary controls fit above the fold on a phone.
  await page.goto("/expenses/new");
  const amount = page.getByPlaceholder("0");
  await expect(amount).toBeFocused();
  const box = await page.getByRole("radiogroup", { name: "What was it for?" }).boundingBox();
  const vh = page.viewportSize()!.height;
  expect(box!.y).toBeLessThan(vh);
});

test("Me opens your page: profile, your money, household settings, theme and sign-out", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/home");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Me", exact: true }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Me", exact: true })).toHaveAttribute("aria-current", "page");

  const main = page.getByRole("main");
  await expect(main.getByRole("link", { name: /^Your profile: Alex/ })).toHaveAttribute("href", "/profile");
  await expect(main.getByRole("link", { name: /^Your spending/ })).toHaveAttribute("href", "/me");
  await expect(main.getByRole("link", { name: /^Categories & budgets/ })).toHaveAttribute("href", "/me/categories");
  await expect(main.getByRole("link", { name: /^Household settings/ })).toHaveAttribute("href", "/settings");
  await expect(main.getByRole("button", { name: "Sign out" })).toBeVisible();

  // The theme switches right here.
  const theme = main.getByRole("radiogroup", { name: "Theme" });
  await theme.getByRole("radio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await expect(theme.getByRole("radio", { name: "Dark" })).toHaveAttribute("aria-checked", "true");
  await theme.getByRole("radio", { name: "System" }).click();
  await expect(theme.getByRole("radio", { name: "System" })).toHaveAttribute("aria-checked", "true");

  // Pages opened from it come back to it.
  await main.getByRole("link", { name: /^My expenses/ }).click();
  await expect(page).toHaveURL(/\/me\/expenses$/);
  await page.getByRole("link", { name: "Back to Me" }).click();
  await expect(page).toHaveURL(/\/account$/);
  expect(errors).toEqual([]);
});

test("deeper pages have a back button, since an installed iPhone app has no browser back", async ({ page }) => {
  // A detail page goes up to its list (by history here, so the list keeps its place).
  await page.goto("/items");
  await expect(page.getByRole("link", { name: /^Back/ })).toHaveCount(0);
  await page.getByRole("link", { name: /^Car / }).click();
  await expect(page).toHaveURL(/\/items\/[^/]+$/);
  await page.getByRole("link", { name: "Back to Items" }).click();
  await expect(page).toHaveURL(/\/items$/);

  // A form returns to wherever it was opened from…
  await page.goto("/me/categories");
  await page.getByRole("link", { name: "Add personal expense" }).click();
  await expect(page).toHaveURL(/\/me\/expenses\/new$/);
  await page.getByRole("link", { name: "Back", exact: true }).click();
  await expect(page).toHaveURL(/\/me\/categories$/);

  // …and, opened directly with nothing to return to, to its list.
  await page.goto("/expenses/new");
  await page.getByRole("link", { name: "Back", exact: true }).click();
  await expect(page).toHaveURL(/\/expenses$/);

  // The account pages sit under Me: opened directly, they still lead back to your page.
  await page.goto("/settings");
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Me", exact: true })).toHaveAttribute("aria-current", "true");
  await page.getByRole("link", { name: "Back to Me" }).click();
  await expect(page).toHaveURL(/\/account$/);
});
