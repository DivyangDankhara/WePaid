import { expect, test } from "@playwright/test";

test.describe("landing page", () => {
  test.describe("visitor", () => {
    test.use({ storageState: { cookies: [], origins: [] } });

    test("renders the marketing page with working CTAs", async ({ page }) => {
      await page.goto("/");
      await expect(page.getByRole("heading", { level: 1 })).toContainText("paid for the car");
      await expect(page.getByRole("link", { name: /Start your household/ })).toHaveAttribute("href", "/signup");
      await expect(page.getByRole("link", { name: "Sign in" }).first()).toHaveAttribute("href", "/login");
      await expect(page.locator("#answers")).toBeVisible();
      await expect(page.locator("#how")).toBeVisible();
      await expect(page.locator("#compare")).toBeVisible();
      await page.getByRole("link", { name: "Get started" }).click();
      await expect(page).toHaveURL(/\/signup$/);
    });

    test("has no horizontal overflow on a phone", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/");
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  });

  test("a signed-in member is sent straight to the dashboard", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/home$/);
    await expect(page.getByText("Where it went this month")).toBeVisible();
  });
});
