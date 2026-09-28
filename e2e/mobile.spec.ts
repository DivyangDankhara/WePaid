import { expect, test } from "@playwright/test";

test("phone layout: bottom tabs, centre add button, no horizontal scroll", async ({ page }) => {
  await page.goto("/home");

  const tabs = page.getByRole("navigation").filter({ has: page.getByRole("link", { name: "Add expense" }) });
  await expect(tabs).toBeVisible();
  // One slot per ledger: household, friends, personal.
  await expect(tabs.getByRole("link", { name: "Home" })).toBeVisible();
  await expect(tabs.getByRole("link", { name: "Expenses" })).toBeVisible();
  await expect(tabs.getByRole("link", { name: "Friends" })).toBeVisible();
  await expect(tabs.getByRole("link", { name: "Me", exact: true })).toBeVisible();

  // People is off the bar to make room, so it has to stay one tap from Home.
  await page.goto("/home");
  await page.getByRole("link", { name: "People" }).first().click();
  await expect(page).toHaveURL(/\/people$/);

  for (const path of ["/home", "/expenses", "/items", "/people", "/settings", "/expenses/new", "/me", "/me/expenses", "/me/categories", "/me/expenses/new", "/friends", "/friends/new", "/friends/groups/new"]) {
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
