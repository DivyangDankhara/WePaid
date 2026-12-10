import { expect, test } from "@playwright/test";

/**
 * The rule that matters most: a shared expense between people who live in the
 * same household must never reach the household ledger.
 */
test("a shared expense is visible to its people and invisible to the household", async ({ page }) => {
  // Unique per run: the suite adds a real row each time it executes.
  const label = `E2E lunch ${Date.now()}`;

  await page.goto("/friends");
  await expect(page.getByRole("heading", { name: /Shared with people/ })).toBeVisible();
  await expect(page.getByText("You are owed")).toBeVisible();
  await expect(page.getByText("Rahul Nair").first()).toBeVisible();

  await page.getByRole("link", { name: /Add shared expense/ }).first().click();
  await expect(page).toHaveURL(/\/friends\/new$/);

  await page.getByLabel("Amount").fill("900");
  await page.getByRole("button", { name: /^Rahul Nair$/ }).click();
  await page.getByLabel("What for?").fill(label);
  await page.getByRole("button", { name: "Add shared expense" }).click();

  // With one other person and no group, saving lands on their page.
  await expect(page).toHaveURL(/\/friends\/(?!new)[^/]+$/);
  await expect(page.getByText(label)).toBeVisible();
  // Split evenly: ₹450 of the ₹900 is owed back.
  await expect(page.getByText("₹450").first()).toBeVisible();

  // The household ledger never sees it.
  await page.goto("/expenses");
  await expect(page.getByText(label)).toHaveCount(0);
});

test("splitting equally always adds back up to the total", async ({ page }) => {
  await page.goto("/friends/new");
  await page.getByLabel("Amount").fill("1000");
  await page.getByRole("button", { name: /^Rahul Nair$/ }).click();
  await page.getByRole("button", { name: /^Meera Iyer$/ }).click();

  // ₹1,000 over three people is 333.34 + 333.33 + 333.33 — never 3 × 333.33.
  await expect(page.getByText("₹333.34")).toBeVisible();
  await expect(page.getByText("₹333.33")).toHaveCount(2);
});

test("exact shares must reconcile before the expense can be saved", async ({ page }) => {
  await page.goto("/friends/new");
  await page.getByLabel("Amount").fill("1000");
  await page.getByRole("button", { name: /^Rahul Nair$/ }).click();
  await page.getByRole("radio", { name: "Exact amounts" }).click();

  await page.getByLabel(/Share for Rahul Nair/).fill("100");
  await expect(page.getByText(/still to assign/)).toBeVisible();
  // Saving says why it can't, instead of a greyed-out button with no reason.
  await page.getByRole("button", { name: "Add shared expense" }).click();
  await expect(page.getByText("The shares don't add up to the total yet")).toBeVisible();
  await expect(page).toHaveURL(/\/friends\/new$/);

  await page.getByLabel(/Share for Rahul Nair/).fill("500");
  await expect(page.getByText("Shares add up.")).toBeVisible();
});
