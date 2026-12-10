import { expect, test } from "@playwright/test";

test.describe.configure({ mode: "serial" });

test("personal dashboard shows my spend, budget pacing and categories", async ({ page }) => {
  await page.goto("/me");
  await expect(page.getByText(/^Your spending · \S+ \d{4}$/)).toBeVisible();
  await expect(page.getByRole("meter").first()).toBeVisible();
  await expect(page.getByText("By category")).toBeVisible();
  await expect(page.getByText("Paid for the household")).toBeVisible();
  await expect(page.getByText("Total out of pocket")).toBeVisible();
});

test("the + button follows the ledger you are in", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/home");
  await expect(page.getByRole("link", { name: "Add expense", exact: true })).toHaveAttribute("href", "/expenses/new");
  await page.goto("/me");
  await expect(page.getByRole("link", { name: "Add personal expense" })).toHaveAttribute("href", "/me/expenses/new");
});

test("add, edit and delete a personal expense; it never reaches the household ledger", async ({ page }) => {
  await page.goto("/me/expenses/new");
  await expect(page.getByRole("navigation", { name: "Which ledger" }).getByRole("link", { name: "Personal" })).toHaveAttribute("aria-current", "page");
  await page.getByPlaceholder("0").fill("275");
  await page.getByRole("radio", { name: /Transport/ }).click();
  await page.getByLabel(/What was it\?/).fill("E2E Metro ride");
  await page.getByRole("button", { name: "Add expense", exact: true }).click();
  await expect(page.getByText("₹275 on Transport")).toBeVisible();
  await page.waitForURL("**/me");

  // It shows up in my ledger…
  await page.goto("/me/expenses?q=E2E");
  await expect(page.getByRole("button", { name: /E2E Metro ride.*₹275/ })).toBeVisible();
  // …and not in the household one.
  await page.goto("/expenses?q=E2E");
  await expect(page.getByText("Nothing matches")).toBeVisible();

  // Edit, then delete.
  await page.goto("/me/expenses?q=E2E");
  await page.getByRole("button", { name: /E2E Metro ride/ }).click();
  await expect(page.getByRole("heading", { name: "Edit expense" })).toBeVisible();
  await page.getByRole("dialog").getByPlaceholder("0").fill("300");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Updated ₹300")).toBeVisible();
  await page.getByRole("button", { name: /E2E Metro ride.*₹300/ }).click();
  await page.getByRole("button", { name: "Delete expense" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("Expense deleted")).toBeVisible();
  await expect(page.getByText("Nothing matches")).toBeVisible();
});

test("categories: create with a budget, see its meter, archive it", async ({ page }) => {
  await page.goto("/me/categories");
  await page.getByRole("button", { name: "Add category" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("E2E Coffee");
  await dialog.getByLabel("Monthly budget").fill("1500");
  await dialog.getByRole("button", { name: "Add category" }).click();
  await expect(page.getByText("E2E Coffee added")).toBeVisible();
  const row = page.locator("li", { hasText: "E2E Coffee" }).first();
  await expect(row.getByRole("meter")).toBeVisible();
  await expect(row).toContainText("₹1,500");
  await row.getByRole("button", { name: "Archive E2E Coffee" }).click();
  // The "N archived" disclosure, not the "E2E Coffee archived" toast that may still be showing.
  await page.getByText(/^\d+ archived$/).click();
  const archivedRow = page.locator("li", { hasText: "E2E Coffee" }).first();
  await archivedRow.getByRole("button", { name: "Delete E2E Coffee" }).click();
  // Deleting asks first.
  const confirm = page.getByRole("alertdialog");
  await expect(confirm).toContainText("Delete E2E Coffee?");
  await confirm.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("E2E Coffee deleted")).toBeVisible();
});

test("overall budget can be changed and drives the dashboard hint", async ({ page }) => {
  await page.goto("/me/categories");
  const input = page.getByLabel("Monthly budget", { exact: true }).first();
  await expect(input).toHaveValue("25000"); // seeded value, and proves hydration is done before we type
  await input.fill("40000");
  await page.getByRole("button", { name: "Save" }).first().click();
  await expect(page.getByText("Budget saved")).toBeVisible();
  await page.goto("/me");
  await expect(page.getByText(/of ₹40,000/)).toBeVisible();
  await page.goto("/me/categories");
  const again = page.getByLabel("Monthly budget", { exact: true }).first();
  await expect(again).toHaveValue("40000");
  await again.fill("25000");
  await page.getByRole("button", { name: "Save" }).first().click();
  await expect(page.getByText("Budget saved")).toBeVisible();
});

test("after a save, Add stays busy until the page has moved on, so a second tap can't save twice", async ({ page }) => {
  await page.goto("/me/expenses/new");
  // Hold the navigation to /me for a while, as a slow phone connection would.
  await page.route(/\/me(\?|$)/, async (route) => {
    if (route.request().method() === "GET") await new Promise((r) => setTimeout(r, 1500));
    await route.continue().catch(() => {});
  });
  await page.getByPlaceholder("0").fill("13.57");
  await page.getByRole("radio", { name: /Transport/ }).click();
  await page.getByLabel(/What was it\?/).fill("E2E double tap");
  // The submit button (its accessible name gains "Loading" while busy).
  const add = page.locator('form button[type="submit"]').first();
  await add.click();
  await expect(page.getByText("₹13.57 on Transport")).toBeVisible();
  // Still on the form, and the button is not tappable again.
  expect(page.url()).toContain("/me/expenses/new");
  await expect(add).toBeDisabled();
  await page.waitForURL("**/me");
  await page.unrouteAll({ behavior: "ignoreErrors" });

  await page.goto("/me/expenses?q=E2E double tap");
  await expect(page.getByRole("button", { name: /E2E double tap/ })).toHaveCount(1);
  await page.getByRole("button", { name: /E2E double tap/ }).click();
  await page.getByRole("button", { name: "Delete expense" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("Expense deleted")).toBeVisible();
});

test("a save that never reaches the server says so, and keeps what was typed", async ({ page }) => {
  await page.goto("/me/expenses/new");
  await page.route("**/me/expenses/new", (route) => (route.request().method() === "POST" ? route.abort("internetdisconnected") : route.continue()));
  await page.getByPlaceholder("0").fill("42");
  await page.getByRole("radio", { name: /Transport/ }).click();
  await page.getByRole("button", { name: "Add expense", exact: true }).click();
  await expect(page.getByText(/Couldn't save/).first()).toBeVisible();
  await expect(page.getByPlaceholder("0")).toHaveValue("42");
  await expect(page.getByRole("button", { name: "Add expense", exact: true })).toBeEnabled();
});
