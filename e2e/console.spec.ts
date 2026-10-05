import { expect, test } from "@playwright/test";

test("no console errors or warnings across the app", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const logs: string[] = [];
  const hook = (p: typeof page) => {
    p.on("pageerror", (e) => logs.push(`PAGEERROR ${p.url()}: ${e.message}`));
    p.on("console", (m) => {
      if (m.type() === "error" || m.type() === "warning") logs.push(`${m.type().toUpperCase()} ${p.url()}: ${m.text().slice(0, 300)}`);
    });
  };
  hook(page);
  for (const path of ["/home", "/expenses", "/expenses/new", "/items", "/items/new", "/people", "/settings", "/profile", "/me", "/me/expenses", "/me/expenses/new", "/me/categories"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
  }
  // item detail + edit
  await page.goto("/items");
  await page.getByRole("link", { name: /^Car / }).click();
  await page.waitForLoadState("networkidle");
  await page.getByRole("link", { name: "Edit" }).click();
  await page.waitForLoadState("networkidle");
  // open the menus/sheets that mount on interaction
  await page.goto("/home");
  // The sidebar's ⋯ menu, then the phone's avatar menu. Wait for each to open: an Escape that lands
  // mid-animation, before focus moves into the menu, is ignored.
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: width > 1000 ? 720 : 844 });
    await page.getByRole("button", { name: "Account menu" }).click();
    await expect(page.getByRole("menu")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toBeHidden();
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByRole("button", { name: /Groceries|Fuel|Parking|Toll|Service|Consumables/ }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");

  const visitor = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const v = await visitor.newPage();
  hook(v);
  for (const path of ["/", "/login", "/signup"]) {
    await v.goto(path);
    await v.waitForLoadState("networkidle");
  }
  await visitor.close();

  const relevant = logs.filter((l) => !/Download the React DevTools|Fast Refresh|\[HMR\]|hot-reloader/i.test(l));
  console.log(relevant.length ? relevant.join("\n") : "(clean)");
  expect(relevant).toEqual([]);
});
