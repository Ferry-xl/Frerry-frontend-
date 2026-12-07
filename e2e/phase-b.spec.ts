import { expect, test } from "@playwright/test";
import { expectNoA11yViolations, signIn } from "./helpers";

test.beforeEach(async ({ page }) => {
  await signIn(page, "owner@acme.test");
  await expect(page.getByRole("heading", { name: "Overview", level: 1 })).toBeVisible();
});

async function noHorizontalScroll(page: import("@playwright/test").Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
}

test.describe("API keys", () => {
  test("a new key is shown once and never again", async ({ page }, info) => {
    const label = `e2e ${info.project.name} ${Date.now()}`;
    await page.goto("/keys");
    await page.getByRole("button", { name: "Create key" }).click();
    await page.getByLabel("Label").fill(label);
    await page.getByRole("dialog").getByRole("button", { name: "Create key" }).click();

    const secret = (await page.getByTestId("one-time-secret").textContent())!;
    expect(secret).toMatch(/^rly_live_/);
    await page.getByLabel("I have saved this API key").check();
    await page.getByRole("button", { name: "Done" }).click();

    const row = page.getByRole("row").filter({ hasText: label });
    await expect(row).toContainText(`${secret.slice(0, 17)}…`);
    await page.reload();
    await expect(page.getByRole("row").filter({ hasText: label })).toBeVisible();
    expect(await page.content()).not.toContain(secret);
  });

  test("keys page is accessible", async ({ page }) => {
    await page.goto("/keys");
    await expect(page.getByRole("table")).toBeVisible();
    await expectNoA11yViolations(page);
    await noHorizontalScroll(page);
  });
});

test.describe("budget", () => {
  test("overview links to top-up", async ({ page }) => {
    await page.getByRole("link", { name: "Top up" }).click();
    await expect(page.getByRole("heading", { name: "Top up", level: 1 })).toBeVisible();
  });

  test("top-up shows memo, QR and deposits, and is accessible", async ({ page }) => {
    await page.goto("/budget/top-up");
    await expect(page.getByText("4815162342")).toBeVisible();
    await expect(page.getByRole("img", { name: /QR code to pay XLM/ })).toBeVisible();
    await page.getByRole("button", { name: "USDC" }).click();
    await expect(page.getByText(/converted to XLM at the market rate/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Confirmed deposits" })).toBeVisible();
    await expect(page.getByRole("table")).toBeVisible();
    await expectNoA11yViolations(page);
    await noHorizontalScroll(page);
  });

  test("budget page is accessible", async ({ page }) => {
    await page.goto("/budget");
    await expect(page.getByRole("heading", { name: "Top-up history" })).toBeVisible();
    await expect(page.getByRole("table")).toBeVisible();
    await expectNoA11yViolations(page);
  });
});

test.describe("transactions", () => {
  test("filter by status, open a transaction and go back", async ({ page }) => {
    await page.goto("/transactions");
    await expect(page.getByRole("table")).toBeVisible();

    await page.getByRole("combobox", { name: "Status" }).click();
    await page.getByRole("option", { name: "Failed" }).click();
    await page.getByRole("button", { name: "Apply filters" }).click();
    await expect(page).toHaveURL(/status=failed/);
    const rows = page.getByRole("table").getByRole("row");
    await expect(rows.nth(1)).toContainText("Failed");
    await expect(page.getByRole("table").getByText("Confirmed")).toHaveCount(0);

    await rows.nth(1).getByRole("link").click();
    await expect(page.getByRole("heading", { name: /Transaction/, level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: /View on Stellar Expert/ })).toHaveAttribute("href", /stellar\.expert\/explorer\/testnet\/tx\/[0-9a-f]{64}/);
    await expect(page.getByText("Failed on the network")).toBeVisible();
    await expectNoA11yViolations(page);

    await page.goBack();
    await expect(page).toHaveURL(/status=failed/);
    await expect(page.getByRole("combobox", { name: "Status" })).toHaveText("Failed");
  });

  test("rejects an invalid contract ID on the client", async ({ page }) => {
    await page.goto("/transactions");
    await page.getByLabel("Contract ID").fill("CNOTVALID");
    await page.getByRole("button", { name: "Apply filters" }).click();
    await expect(page.getByText(/Enter a valid contract ID/)).toBeVisible();
    await expect(page).not.toHaveURL(/contractId=/);
  });

  test("transactions page is accessible", async ({ page }) => {
    await page.goto("/transactions");
    await expect(page.getByRole("table")).toBeVisible();
    await expectNoA11yViolations(page);
    await noHorizontalScroll(page);
  });
});
