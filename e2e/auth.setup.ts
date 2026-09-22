import { expect, test as setup } from "@playwright/test";

export const ALEX_STATE = "e2e/.auth/alex.json";

/** Signs in once; every authenticated test reuses the cookies (Better Auth rate-limits sign-in). */
setup("sign in as alex", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("alex@demo.local");
  await page.getByLabel("Password").fill("sharehold-demo");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/home");
  await expect(page.getByText("Where it went this month")).toBeVisible();
  await page.context().storageState({ path: ALEX_STATE });
});
