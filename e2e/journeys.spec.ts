import { expect, test, type Browser, type Page } from "@playwright/test";

/**
 * Journeys the other specs don't walk: an item's whole life, two strangers becoming friends and
 * settling up, and running a household (join, hand over ownership, remove someone). Every test signs
 * up fresh people, so it needs nothing from the seed and can run again on the same database.
 */

async function signUp(browser: Browser, name: string): Promise<{ page: Page; email: string }> {
  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await ctx.newPage();
  const email = `${name.toLowerCase().replace(/\W+/g, "-")}-${Date.now()}@demo.local`;
  await page.goto("/signup");
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("wepaid-demo");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/onboarding");
  return { page, email };
}

async function createHousehold(page: Page, name: string) {
  await page.getByLabel("Household name").fill(name);
  await page.getByRole("button", { name: "Create household" }).click();
  await page.waitForURL(/\/(home|onboarding)/);
  // Onboarding may show the invite step before Home.
  if (page.url().includes("/onboarding")) await page.goto("/home");
}

test("an item's life: create, spend on it, then archive it (delete is refused while it has expenses)", async ({ browser }) => {
  const { page } = await signUp(browser, "Item Owner");
  await createHousehold(page, `Items ${Date.now()}`);

  await page.goto("/items/new");
  await page.getByLabel("Name").fill("Scooter");
  await page.getByRole("button", { name: /^Add item|^Save/ }).click();
  await expect(page.getByText("Scooter added")).toBeVisible();
  await page.goto("/items");
  await page.getByRole("link", { name: /Scooter/ }).first().click();
  await page.waitForURL(/\/items\/[^/]+$/);
  const itemUrl = page.url();

  // The page's + adds to this item.
  await page.goto(itemUrl.replace(/\/items\/([^/]+)$/, "/expenses/new?item=$1"));
  await page.getByPlaceholder("0").fill("450");
  await page.getByRole("button", { name: "Add expense", exact: true }).click();
  await expect(page.getByText("₹450 added to Scooter")).toBeVisible();

  await page.goto(itemUrl + "/edit");
  await expect(page.getByText(/Delete is unavailable — 1 expense reference/)).toBeVisible();
  await page.getByRole("button", { name: "Archive" }).click();
  await expect(page.getByText("Scooter archived")).toBeVisible();
  await expect(page.getByRole("button", { name: "Unarchive" })).toBeVisible();
});

test("two strangers become friends, share a bill and settle up to zero", async ({ browser }) => {
  const a = await signUp(browser, "Settle Asha");
  const b = await signUp(browser, "Settle Bharat");

  await a.page.goto("/friends");
  await a.page.getByLabel("Friend's email").fill(b.email);
  await a.page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(a.page.getByText("Request sent")).toBeVisible();

  await b.page.goto("/friends");
  await b.page.getByRole("button", { name: "Accept" }).click();
  await expect(b.page.getByText("Friend added")).toBeVisible();

  await a.page.goto("/friends");
  await a.page.getByRole("link", { name: /Settle Bharat/ }).first().click();
  await a.page.waitForURL(/\/friends\/[^/]+$/);
  const friendUrl = a.page.url();
  await a.page.getByRole("link", { name: "Add shared expense" }).first().click();
  await a.page.waitForURL(/\/friends\/new\?with=/);
  await a.page.getByLabel("Amount").fill("600");
  await a.page.getByLabel("What for?").fill("Concert tickets");
  await a.page.getByRole("button", { name: "Add shared expense", exact: true }).click();
  await expect(a.page.getByText("Expense added")).toBeVisible();

  await a.page.goto(friendUrl);
  await expect(a.page.getByText(/Settle Bharat owes you ₹300/).first()).toBeVisible();
  await a.page.getByRole("button", { name: "Record payment" }).click();
  await a.page.getByRole("alertdialog").getByRole("button", { name: "Record payment" }).click();
  await expect(a.page.getByText(/recorded/)).toBeVisible();
  await expect(a.page.getByText(/all settled/)).toBeVisible();

  // Bharat sees the same: nothing owed either way.
  await b.page.goto("/friends");
  await b.page.getByRole("link", { name: /Settle Asha/ }).first().click();
  await expect(b.page.getByText(/all settled/)).toBeVisible();
});

test("running a household: someone joins, the owner hands over ownership, the new owner removes them", async ({ browser }) => {
  const owner = await signUp(browser, "Admin Owner");
  await createHousehold(owner.page, `Admin ${Date.now()}`);
  await owner.page.goto("/settings");
  const code = (await owner.page.locator("code").first().innerText()).trim();

  const joiner = await signUp(browser, "Admin Joiner");
  await joiner.page.goto(`/onboarding?code=${code}`);
  await joiner.page.getByRole("button", { name: "Join household" }).click();
  await joiner.page.waitForURL("**/home");

  await owner.page.reload();
  await owner.page.getByRole("button", { name: "Make Admin Joiner owner" }).click();
  await owner.page.getByRole("alertdialog").getByRole("button", { name: "Transfer ownership" }).click();
  await expect(owner.page.getByRole("button", { name: "Make Admin Joiner owner" })).toHaveCount(0);

  // The new owner can remove the old one; the invite code changes so they can't walk back in.
  await joiner.page.goto("/settings");
  await joiner.page.getByRole("button", { name: "Remove Admin Owner" }).click();
  await joiner.page.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
  await expect(joiner.page.getByText(/Admin Owner removed · new invite code/)).toBeVisible();
  await owner.page.goto("/home");
  await owner.page.waitForURL("**/onboarding");
});
