import { expect, test } from "@playwright/test";

/**
 * A household expense that only some of the household shared: it still belongs
 * to the household ledger, but only the people on it carry a share.
 */
test("an expense can be narrowed to some of the household", async ({ page }) => {
  const label = `Panipuri ${Date.now()}`;

  await page.goto("/expenses/new");
  await page.getByPlaceholder("0").fill("300");
  await page.getByRole("radio", { name: /Kitchen/ }).first().click();

  const forWhom = page.getByRole("group", { name: "Who was it for" });
  // Everyone is on it by default.
  await expect(page.getByText("Shared by the whole household.")).toBeVisible();
  const boxes = forWhom.getByRole("checkbox");
  const total = await boxes.count();
  for (let i = 0; i < total; i++) await expect(boxes.nth(i)).toHaveAttribute("aria-checked", "true");

  // Drop one person.
  await boxes.last().click();
  await expect(page.getByText(`Only these ${total - 1} split it`, { exact: false })).toBeVisible();

  await page.getByLabel(/^Label/).fill(label);
  await page.getByRole("button", { name: /^Add expense$/ }).click();

  // It is household spend, listed with who it was for.
  await page.goto("/expenses");
  const row = page.locator("li", { hasText: label });
  await expect(row).toBeVisible();
  await expect(row.getByText(`for ${total - 1}`)).toBeVisible();
});

test("the last person cannot be removed from an expense", async ({ page }) => {
  await page.goto("/expenses/new");
  const boxes = page.getByRole("group", { name: "Who was it for" }).getByRole("checkbox");
  const total = await boxes.count();

  // Untick everyone; the final one has to stay on.
  for (let i = 0; i < total; i++) await boxes.nth(i).click();
  const checked = await boxes.evaluateAll((els) => els.filter((e) => e.getAttribute("aria-checked") === "true").length);
  expect(checked).toBe(1);
});
