import { expect, test } from "@playwright/test";
import { expectNoA11yViolations, signIn } from "./helpers";

test.beforeEach(async ({ page }) => {
  await signIn(page, "owner@acme.test");
  await expect(page.getByRole("heading", { name: "Overview", level: 1 })).toBeVisible();
});

const noHorizontalScroll = async (page: import("@playwright/test").Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);

test.describe("policy", () => {
  test("edit, review the diff and save", async ({ page, isMobile }) => {
    test.skip(isMobile, "Writes shared mock state; covered on desktop.");
    await page.goto("/policy");
    const rpm = page.getByLabel("Requests per minute per end user");
    const next = String(20 + Math.floor(Math.random() * 50));
    await rpm.fill(next);
    await page.getByRole("button", { name: "Review changes" }).click();

    const dialog = page.getByRole("alertdialog", { name: "Save policy changes?" });
    await expect(dialog.getByRole("row", { name: /Requests per minute per end user/ })).toContainText(`${next} per minute`);
    await dialog.getByRole("button", { name: "Save policy" }).click();
    await expect(dialog).toBeHidden();

    await page.reload();
    await expect(page.getByLabel("Requests per minute per end user")).toHaveValue(next);
  });

  test("rejects an invalid contract ID", async ({ page }) => {
    await page.goto("/policy");
    await page.getByLabel("Add a contract ID").fill("CBADCONTRACT");
    await page.getByRole("button", { name: "Add contract" }).click();
    await expect(page.getByText(/Enter a valid contract ID/)).toBeVisible();
  });

  test("policy page is accessible", async ({ page }) => {
    await page.goto("/policy");
    await expect(page.getByRole("heading", { name: "Allowed operation types" })).toBeVisible();
    await expectNoA11yViolations(page);
    await noHorizontalScroll(page);
  });
});

test.describe("webhooks", () => {
  test("reveal the secret and send a test event", async ({ page }) => {
    await page.goto("/webhooks");
    const secret = page.getByTestId("webhook-secret");
    await expect(secret).toContainText("•");
    await page.getByRole("button", { name: "Reveal" }).click();
    await expect(secret).not.toContainText("•");
    await expect(secret).toHaveText(/^whsec_/);
    await page.getByRole("button", { name: "Hide" }).click();
    await expect(secret).toContainText("•");

    await page.getByRole("button", { name: "Send test event" }).click();
    const log = page.getByRole("region", { name: "Delivery log" });
    await expect(log.getByRole("cell", { name: "test", exact: true }).first()).toBeVisible();
  });

  test("webhooks page is accessible", async ({ page }) => {
    await page.goto("/webhooks");
    await expect(page.getByRole("region", { name: "Delivery log" }).getByRole("table")).toBeVisible();
    await expectNoA11yViolations(page);
    await noHorizontalScroll(page);
  });
});

test("viewers cannot change policy through the API", async ({ page }) => {
  await page.goto("/login");
  await page.context().clearCookies();
  await signIn(page, "viewer@acme.test");
  await expect(page.getByRole("heading", { name: "Overview", level: 1 })).toBeVisible();
  // Real form submit path is hidden for viewers; call the API directly to prove the server refuses.
  const status = await page.evaluate(async () => {
    const csrf =
      document.cookie
        .split("; ")
        .find((c) => c.startsWith("relay_csrf="))
        ?.split("=")[1] ?? "";
    const res = await fetch("/api/policy", { method: "PUT", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: "{}" });
    return res.status;
  });
  expect(status).toBe(403);
});
