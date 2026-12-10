import { expect, test, type Page } from "@playwright/test";

// Authenticated as alex via the setup project's stored cookies (see auth.setup.ts).

/** Reads a StatTile value as integer paise. */
async function readStat(page: Page, label: string) {
  const text = await page.locator(`[data-slot="stat-tile"][data-label="${label}"] [data-slot="stat-value"]`).innerText();
  const [whole, frac = ""] = text.replace(/[^\d.]/g, "").split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0").slice(0, 2));
}

test.describe.configure({ mode: "serial" });

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  test("unauthenticated users are sent to login, and back to the page after signing in", async ({ page }) => {
    await page.goto("/items?view=all");
    await expect(page).toHaveURL(/\/login\?next=%2Fitems%3Fview%3Dall$/);
    await expect(page.getByText("Welcome back")).toBeVisible();
    await page.getByLabel("Email").fill("alex@demo.local");
    await page.getByLabel("Password").fill("wepaid-demo");
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/items?view=all");
  });

  test("before the page is interactive, a sign-in submit never puts the password in the URL", async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false, storageState: { cookies: [], origins: [] } });
    const p = await ctx.newPage();
    await p.goto("/login");
    await p.getByLabel("Email").fill("alex@demo.local");
    await p.getByLabel("Password").fill("wepaid-demo");
    await p.getByLabel("Password").press("Enter");
    await p.waitForTimeout(500);
    expect(p.url()).not.toContain("password");
    await expect(p.getByRole("button", { name: "Sign in" })).toBeDisabled();
    await ctx.close();
  });

  test("a Node fetch client can sign in and gets a bearer token", async ({ baseURL }) => {
    // Node's fetch sends Sec-Fetch-Mode but no Origin; this only failed against the production server.
    const res = await fetch(`${baseURL}/api/auth/sign-in/email`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "sam@demo.local", password: "wepaid-demo" }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("set-auth-token")).toBeTruthy();
  });

  test("an API path with broken percent-encoding gets a JSON error", async ({ request }) => {
    const res = await request.get("/api/v1/expenses/%E0%A4");
    expect(res.status()).toBe(400);
    expect(await res.json()).toEqual({ error: { code: "invalid_url", message: "The URL's percent-encoding is invalid" } });
    // Better Auth's routes and pages too: a 400 with the security headers, not a bare 500.
    const auth = await request.get("/api/auth/get-session/%E0%A4");
    expect(auth.status()).toBe(400);
    const page = await request.get("/items/%E0%A4");
    expect(page.status()).toBe(400);
    expect(page.headers()["x-frame-options"]).toBe("DENY");
  });

  test("pages and the API refuse framing and don't advertise the framework", async ({ request }) => {
    for (const path of ["/login", "/api/v1/meta", "/offline.html"]) {
      const res = await request.get(path);
      const headers = res.headers();
      expect(headers["content-security-policy"], path).toContain("frame-ancestors 'none'");
      expect(headers["x-frame-options"], path).toBe("DENY");
      expect(headers["x-content-type-options"], path).toBe("nosniff");
      expect(headers["referrer-policy"], path).toBe("strict-origin-when-cross-origin");
      expect(headers["x-powered-by"], path).toBeUndefined();
    }
  });
});

test("dashboard renders household data", async ({ page }) => {
  await page.goto("/home");
  await expect(page.getByText("Where it went this month")).toBeVisible();
  await expect(page.getByText("Who paid this month")).toBeVisible();
  await expect(page.getByText("Last 12 months")).toBeVisible();
  await expect(page.getByRole("link", { name: /Car/ }).first()).toBeVisible();
  // Earlier months: the stepper moves Home back a month, and its cards say which month they are.
  await page.getByRole("navigation", { name: "Month" }).getByRole("link", { name: /^Previous month/ }).click();
  await expect(page).toHaveURL(/\/home\?month=\d{4}-\d{2}$/);
  await expect(page.getByText(/^Where it went in /)).toBeVisible();
  // Household spending is not split: Home shows who paid, never ahead/behind.
  await expect(page.getByText(/\b(ahead|behind)\b/)).toHaveCount(0);
});

test("the floating add button follows the ledger and steps aside on the form", async ({ page }) => {
  await page.goto("/home");
  const fab = page.getByRole("link", { name: "Add expense", exact: true });
  await expect(fab).toBeVisible();
  await expect(fab).toHaveAttribute("href", "/expenses/new");
  await page.goto("/me");
  await expect(page.getByRole("link", { name: "Add personal expense", exact: true })).toHaveAttribute("href", "/me/expenses/new");
  await page.goto("/expenses/new");
  await expect(page.getByRole("link", { name: "Add expense", exact: true })).toHaveCount(0);
});

test("add, edit and delete an expense; totals move by exactly that amount", async ({ page }) => {

  // Baseline from the Car page.
  await page.goto("/items");
  await page.getByRole("link", { name: /^Car / }).first().click();
  await expect(page.getByRole("heading", { name: "Car" })).toBeVisible();
  const carUrl = page.url();
  const before = await readStat(page, "All time");

  // Add ₹1,500 fuel via the item's own button (pre-selects Car).
  await page.getByRole("main").getByRole("link", { name: "Add expense" }).click();
  await expect(page).toHaveURL(/\/expenses\/new\?item=/);
  await expect(page.getByRole("radio", { name: /Car/ })).toHaveAttribute("aria-checked", "true");
  await page.getByPlaceholder("0").fill("1500");
  await page.getByRole("button", { name: "Fuel", exact: true }).click();
  await page.getByRole("button", { name: "Add expense", exact: true }).click();
  await expect(page.getByText("₹1,500 added to Car")).toBeVisible();
  await page.waitForURL(carUrl);

  const afterAdd = await readStat(page, "All time");
  expect(afterAdd - before).toBe(150000);

  // Edit it down to ₹1,000 from the item's expense list (newest, today).
  await page.getByRole("button", { name: /Fuel.*₹1,500/ }).first().click();
  await expect(page.getByRole("heading", { name: "Edit expense" })).toBeVisible();
  const amount = page.getByRole("dialog").getByPlaceholder("0");
  await amount.fill("1000");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Updated ₹1,000")).toBeVisible();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect.poll(() => readStat(page, "All time")).toBe(before + 100000);

  // Delete it.
  await page.getByRole("button", { name: /Fuel.*₹1,000/ }).first().click();
  await page.getByRole("button", { name: "Delete expense" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("Expense deleted")).toBeVisible();
  await expect.poll(() => readStat(page, "All time")).toBe(before);
});

test("validation blocks an empty amount; the most recent item is already picked", async ({ page }) => {
  await page.goto("/expenses/new");
  await expect(page.getByRole("radiogroup", { name: "What was it for?" }).getByRole("radio", { checked: true })).toHaveCount(1);
  await page.getByRole("button", { name: "Add expense", exact: true }).click();
  // A blank amount says what to do, not what is wrong with zero.
  await expect(page.getByText("Enter an amount", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/expenses\/new$/);
});

test("people page shows what each person paid, unsplit, and the item × member matrix", async ({ page }) => {
  await page.goto("/people");
  await expect(page.getByText("What each person has paid for the household.")).toBeVisible();
  await expect(page.getByText(/\b(ahead|behind)\b|fair share/i)).toHaveCount(0);
  await expect(page.getByText("Who paid for what")).toBeVisible();
  await expect(page.getByRole("rowheader", { name: /Car/ }).first()).toBeVisible();
  await page.getByRole("link", { name: "This month" }).click();
  await expect(page).toHaveURL(/range=month/);
});

test("a new user joins via invite code; a wrong code is rejected", async ({ browser, page }) => {
  await page.goto("/settings");
  const code = (await page.locator("code").first().innerText()).trim();
  expect(code).toMatch(/^[A-Z2-9]{8}$/);

  // Explicitly signed-out context — newContext() would otherwise inherit alex's stored cookies.
  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const p2 = await ctx.newPage();
  const stamp = Date.now();
  const email = `joiner-${stamp}@demo.local`;
  const name = `Joiner ${stamp}`;
  await p2.goto("/signup");
  await p2.getByLabel("Your name").fill(name);
  await p2.getByLabel("Email").fill(email);
  await p2.getByLabel("Password").fill("wepaid-demo");
  await p2.getByRole("button", { name: "Create account" }).click();
  await p2.waitForURL("**/onboarding");

  await p2.getByRole("tab", { name: "Join with a code" }).click();
  await p2.getByLabel("Invite code").fill("ZZZZ2222");
  await p2.getByRole("button", { name: "Join household" }).click();
  await expect(p2.getByText("No household has that invite code")).toBeVisible();

  await p2.getByLabel("Invite code").fill(code);
  await p2.getByRole("button", { name: "Join household" }).click();
  await p2.waitForURL("**/home");
  await expect(p2.getByText("12B Rosewood").first()).toBeVisible();

  // The owner now sees the new member.
  await page.reload();
  await expect(page.getByText(name)).toBeVisible();

  // The joiner changes their password, then leaves from their profile.
  await p2.goto("/profile");
  await p2.getByLabel("Current password").fill("wepaid-demo");
  await p2.getByLabel("New password", { exact: true }).fill("wepaid-demo-2");
  await p2.getByLabel("Repeat new password").fill("wepaid-demo-2");
  await p2.getByRole("button", { name: "Change password" }).click();
  await expect(p2.getByText(/Password changed/)).toBeVisible();

  await p2.getByRole("button", { name: "Leave household" }).first().click();
  await p2.getByRole("alertdialog").getByRole("button", { name: "Leave household" }).click();
  await p2.waitForURL("**/onboarding");
  await expect(p2.getByText("Join with a code")).toBeVisible();

  // Out of the household, their own money and friends are still theirs: onboarding leads there.
  await p2.getByRole("link", { name: "Your own money" }).click();
  await p2.waitForURL("**/me");
  await expect(p2.getByText(/^Your spending · \S+ \d{4}$/)).toBeVisible();
  // They paid nothing for the household they left, so there is no tile for it (it would read "₹0").
  await expect(p2.getByText(/^Paid for /)).toHaveCount(0);
  await expect(p2.getByText("No household").first()).toBeVisible();
  await p2.goto("/friends");
  await expect(p2.getByRole("heading", { name: "Shared with people, not the house" })).toBeVisible();
  await p2.goto("/profile");
  await expect(p2.getByText("You are not in a household right now")).toBeVisible();
  await expect(p2.getByRole("heading", { name: name })).toBeVisible();
  // Household pages still need a household.
  await p2.goto("/expenses");
  await p2.waitForURL("**/onboarding");

  // …and the owner no longer sees them as active.
  await page.goto("/settings");
  await expect(page.getByText(name)).toBeHidden(); // collapsed under "Former members"
  await page.getByText("Former members").click();
  await expect(page.getByText(name)).toBeVisible();
  await ctx.close();
});
