import { expect, test } from "@playwright/test";

test.describe.configure({ mode: "serial" });

test("on wide screens the sidebar's ⋯ menu holds the account: profile, settings, theme, sign-out", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/home");
  // Only the account card is in the footer; everything else is in its menu.
  await expect(page.getByRole("link", { name: "Your profile" })).toHaveCount(0);
  await expect(page.getByText("alex@demo.local")).toBeVisible();

  await page.getByRole("button", { name: "Account menu" }).click();
  await expect(page.getByRole("menuitem", { name: "Household settings" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Sign out" })).toBeVisible();
  await page.getByRole("menuitemradio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  // Picking a theme leaves the menu open, so you can see the tick move and try another.
  await expect(page.getByRole("menuitemradio", { name: "Dark" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("menuitemradio", { name: "System" }).click();

  await page.getByRole("menuitem", { name: "Your profile" }).click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(page.getByText("In this household")).toBeVisible();
  expect(errors).toEqual([]);
});

test("on phones the same things are on the Me tab's page, not in a menu", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/home");
  await expect(page.getByRole("button", { name: "Account menu" })).toHaveCount(0);
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Me", exact: true }).click();
  const main = page.getByRole("main");
  await expect(main.getByRole("link", { name: /^Household settings/ })).toBeVisible();
  await expect(main.getByRole("radiogroup", { name: "Theme" })).toBeVisible();
  await expect(main.getByRole("button", { name: "Sign out" })).toBeVisible();
  await main.getByRole("link", { name: /^Your profile: / }).click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(page.getByText("In this household")).toBeVisible();
});

test("display name can be changed and is reflected in the header", async ({ page }) => {
  await page.goto("/profile");
  const input = page.getByLabel("Display name");
  await input.fill("Alexander");
  await page.getByRole("button", { name: "Save" }).first().click();
  await expect(page.getByText("Profile updated")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Alexander" })).toBeVisible();
  // revert so other tests keep their expectations
  await input.fill("Alex");
  await page.getByRole("button", { name: "Save" }).first().click();
  await expect(page.getByRole("heading", { name: "Alex", exact: true })).toBeVisible();
});

test("an owner with other members cannot leave, but is pointed at transfer", async ({ page }) => {
  await page.goto("/profile");
  await expect(page.getByText(/You own this household, so you cannot leave/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Transfer ownership" })).toHaveAttribute("href", "/settings#members");
  await expect(page.getByRole("button", { name: /^Leave / })).toHaveCount(0);
});

test("wrong current password is rejected inline", async ({ page }) => {
  await page.goto("/profile");
  await page.getByLabel("Current password").fill("definitely-wrong");
  await page.getByLabel("New password", { exact: true }).fill("another-long-one");
  await page.getByLabel("Repeat new password").fill("another-long-one");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("Invalid password")).toBeVisible();
});
