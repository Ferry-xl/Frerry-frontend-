import { expect, test } from "@playwright/test";
import { expectNoA11yViolations, signIn, TOTP } from "./helpers";

test.describe("authentication", () => {
  test("redirects signed-out users to login and back", async ({ page }) => {
    await page.goto("/settings/security");
    await expect(page).toHaveURL(/\/login\?next=%2Fsettings%2Fsecurity/);
    await page.getByLabel("Email").fill("owner@acme.test");
    await page.getByLabel("Password").fill("correct-horse-battery");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { name: "Security", level: 1 })).toBeVisible();
  });

  test("login page is accessible", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Sign in to Relay" })).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test("rejects a wrong password", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill("owner@acme.test");
    await page.getByLabel("Password").fill("nope");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("Email or password is incorrect.")).toBeVisible();
  });

  test("two-factor sign-in", async ({ page }) => {
    await signIn(page, "dev@acme.test");
    await page.getByLabel("Authentication code").fill(TOTP);
    await page.getByRole("button", { name: "Verify" }).click();
    await expect(page.getByRole("heading", { name: "Overview", level: 1 })).toBeVisible();
  });

  test("session cookie is httpOnly and nothing is in localStorage", async ({ page, context }) => {
    await signIn(page, "owner@acme.test");
    await expect(page.getByRole("heading", { name: "Overview", level: 1 })).toBeVisible();
    const session = (await context.cookies()).find((c) => c.name === "relay_session");
    expect(session?.httpOnly).toBe(true);
    expect(session?.secure).toBe(true);
    expect(await page.evaluate(() => document.cookie)).not.toContain("relay_session");
    expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k !== "theme"))).toEqual([]);
  });

  test("sign out ends the session", async ({ page, isMobile }) => {
    await signIn(page, "owner@acme.test");
    await expect(page.getByRole("heading", { name: "Overview", level: 1 })).toBeVisible();
    test.skip(isMobile, "Same flow; covered on desktop.");
    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);
    await page.goto("/");
    await expect(page).toHaveURL(/\/login/);
  });

  test("blocks cross-site writes at the proxy", async ({ request }) => {
    const res = await request.post("/api/auth/login", {
      headers: { Origin: "https://evil.test", "Sec-Fetch-Site": "cross-site" },
      data: { email: "owner@acme.test", password: "x" },
    });
    expect(res.status()).toBe(403);
  });
});

test.describe("role-based access", () => {
  test("tenant users get a 404 for operator routes", async ({ page }) => {
    await signIn(page, "owner@acme.test");
    await expect(page.getByRole("heading", { name: "Overview", level: 1 })).toBeVisible();
    const res = await page.goto("/ops");
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Operator console" })).toHaveCount(0);
  });

  test("operators without a tenant cannot read tenant data through the API", async ({ page }) => {
    await signIn(page, "ops@relay.test");
    await expect(page.getByRole("heading", { name: "Operator console", level: 1 })).toBeVisible();
    // Operators have no tenant, so tenant endpoints refuse them too.
    const res = await page.request.get("/api/tenant/summary");
    expect(res.status()).toBe(403);
  });

  test("operators land on the operator console", async ({ page }) => {
    await signIn(page, "ops@relay.test");
    await expect(page).toHaveURL(/\/ops$/);
    await page.goto("/");
    await expect(page).toHaveURL(/\/ops$/);
  });
});
