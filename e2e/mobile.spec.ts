import { expect, test } from "@playwright/test";

test("phone layout: bottom tabs, centre add button, no horizontal scroll", async ({ page }) => {
  await page.goto("/home");

  const tabs = page.getByRole("navigation").filter({ has: page.getByRole("link", { name: "Add expense" }) });
  await expect(tabs).toBeVisible();
  await expect(tabs.getByRole("link", { name: "Home" })).toBeVisible();
  await expect(tabs.getByRole("link", { name: "People" })).toBeVisible();

  for (const path of ["/home", "/expenses", "/items", "/people", "/settings", "/expenses/new", "/me", "/me/expenses", "/me/categories", "/me/expenses/new"]) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${path} overflows horizontally by ${overflow}px`).toBeLessThanOrEqual(0);
  }

  // The add form's primary controls fit above the fold on a phone.
  await page.goto("/expenses/new");
  const amount = page.getByPlaceholder("0");
  await expect(amount).toBeFocused();
  const box = await page.getByRole("radiogroup", { name: "Item" }).boundingBox();
  const vh = page.viewportSize()!.height;
  expect(box!.y).toBeLessThan(vh);
});
