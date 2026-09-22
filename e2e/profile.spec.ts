import { expect, test } from "@playwright/test";

test.describe.configure({ mode: "serial" });

test("the account menu opens without errors and leads to the profile", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/home");
  await page.getByRole("button", { name: "Account menu" }).click();
  await expect(page.getByRole("menuitem", { name: "Your profile" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Sign out" })).toBeVisible();
  await expect(page.getByRole("menuitemradio", { name: "Dark" })).toBeVisible();
  await page.getByRole("menuitem", { name: "Your profile" }).click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(page.getByText("In this household")).toBeVisible();
  expect(errors).toEqual([]);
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
