import { expect, test, type Page } from "@playwright/test";
import { expectNoA11yViolations, signIn } from "./helpers";

const noHorizontalScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);

async function signInAsOperator(page: Page) {
  await signIn(page, "ops@relay.test");
  await expect(page.getByRole("heading", { name: "Operator console", level: 1 })).toBeVisible();
}

test.describe("operator console", () => {
  test("credit a tenant; the tenant sees it and it is audited", async ({ page, browser, isMobile }) => {
    test.skip(isMobile, "Writes shared mock state; covered on desktop.");
    const reason = `Goodwill credit e2e ${Date.now()}`;
    await signInAsOperator(page);
    await page.getByRole("link", { name: "Umbrella Games" }).click();
    await expect(page.getByRole("heading", { name: "Umbrella Games", level: 1 })).toBeVisible();

    await page.getByRole("button", { name: "Adjust budget" }).click();
    await page.getByLabel("Amount (XLM)").fill("25");
    await page.getByLabel("Reason").fill(reason);
    await page.getByRole("button", { name: "Review adjustment" }).click();
    await expect(page.getByRole("dialog", { name: "Confirm adjustment" })).toContainText("+25.0000000 XLM");
    await page.getByRole("button", { name: "Apply credit" }).click();
    await expect(page.getByRole("cell", { name: reason })).toBeVisible();

    await page.getByRole("link", { name: "Operator actions on Umbrella Games" }).click();
    await expect(page.getByText("Tenant: Umbrella Games")).toBeVisible();
    const row = page.getByRole("row", { name: new RegExp(reason) });
    await expect(row).toContainText("Adjusted budget by +25 XLM");
    await expect(row).toContainText("Jo Operator");

    const tenant = await (await browser.newContext()).newPage();
    await signIn(tenant, "pat@umbrella.test");
    await expect(tenant.getByRole("heading", { name: "Overview", level: 1 })).toBeVisible();
    await tenant.goto("/budget");
    await expect(tenant.getByRole("cell", { name: reason })).toBeVisible();
    await tenant.goto("/activity");
    await expect(tenant.getByRole("heading", { name: "Activity", level: 1 })).toBeVisible({ timeout: 30_000 });
    const activity = tenant.getByRole("row", { name: new RegExp(reason) });
    await expect(activity).toContainText("Relay");
    await expect(activity).not.toContainText("Jo Operator");
    await tenant.context().close();
  });

  test("suspend and reactivate a tenant", async ({ page, browser, isMobile }) => {
    test.skip(isMobile, "Writes shared mock state; covered on desktop.");
    await signInAsOperator(page);
    await page.goto("/ops/tenants/ten_globex");
    await page.getByRole("button", { name: "Suspend" }).click();
    await page.getByLabel("Reason").fill("Fraud review, case e2e");
    await page.getByRole("button", { name: "Suspend tenant" }).click();
    await expect(page.getByText(/Reason: Fraud review, case e2e/)).toBeVisible();

    const tenant = await (await browser.newContext()).newPage();
    await signIn(tenant, "kim@globex.test");
    await expect(tenant.getByText("Your account is suspended")).toBeVisible();

    await page.getByRole("button", { name: "Reactivate" }).click();
    await page.getByLabel("Reason").fill("Review cleared, case e2e");
    await page.getByRole("button", { name: "Reactivate tenant" }).click();
    await expect(page.getByRole("button", { name: "Suspend" })).toBeVisible();
    await tenant.reload();
    await expect(tenant.getByRole("heading", { name: "Overview", level: 1 })).toBeVisible();
    await expect(tenant.getByText("Your account is suspended")).toBeHidden();
    await tenant.context().close();
  });

  test("operator pages are accessible and fit on screen", async ({ page }) => {
    // Five routes, each compiled on first visit by the dev server.
    test.setTimeout(120_000);
    await signInAsOperator(page);
    const pages: [string, (p: Page) => ReturnType<Page["getByRole"]>][] = [
      ["/ops", (p) => p.getByRole("heading", { name: "Needs attention" })],
      ["/ops/tenants", (p) => p.getByRole("link", { name: "Acme Wallet" })],
      ["/ops/tenants/ten_acme", (p) => p.getByRole("heading", { name: "Budget history" })],
      ["/ops/sponsors", (p) => p.getByRole("button", { name: "Pause Sponsor 1" })],
      ["/ops/audit", (p) => p.getByRole("cell", { name: /Unpaid invoice/ }).first()],
    ];
    for (const [path, ready] of pages) {
      await page.goto(path);
      await expect(ready(page)).toBeVisible({ timeout: 30_000 });
      await expect(page.getByRole("status", { name: /^Loading/ })).toHaveCount(0);
      await expectNoA11yViolations(page);
      await noHorizontalScroll(page);
    }
  });

  test("tenant owners cannot reach the console or its API", async ({ page }) => {
    await signIn(page, "owner@acme.test");
    await expect(page.getByRole("heading", { name: "Overview", level: 1 })).toBeVisible();
    expect((await page.goto("/ops/tenants"))?.status()).toBe(404);
    expect((await page.request.get("/api/ops/summary")).status()).toBe(403);
  });
});
