import { expect, test } from "@playwright/test";
import { expectNoA11yViolations, signIn } from "./helpers";

test.beforeEach(async ({ page }) => {
  await signIn(page, "owner@acme.test");
  await expect(page.getByRole("heading", { name: "Overview", level: 1 })).toBeVisible();
});

test("shows figures, the low budget warning and the spend chart", async ({ page }) => {
  await expect(page.getByText("1,234.5000000 XLM").first()).toBeVisible();
  await expect(page.getByText("Your budget is running low")).toBeVisible();
  await expect(page.getByText("(estimate)").first()).toBeVisible();
  await expect(page.getByRole("img", { name: "Daily spend (XLM)" })).toBeVisible();
  await page.getByRole("button", { name: "Show data table" }).click();
  await expect(page.getByRole("table")).toBeVisible();
});

test("overview is accessible in light and dark themes", async ({ page }) => {
  await expect(page.getByText("1,234.5000000 XLM").first()).toBeVisible();
  await expectNoA11yViolations(page);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expectNoA11yViolations(page);
});

test("theme can be changed from the header", async ({ page }) => {
  await page.getByRole("button", { name: "Change theme" }).click();
  await page.getByRole("menuitemradio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
});

test("keyboard users can skip to content", async ({ page, isMobile }) => {
  test.skip(isMobile, "No keyboard on mobile.");
  await page.reload();
  await expect(page.getByText("1,234.5000000 XLM").first()).toBeVisible();
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to main content" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main")).toBeFocused();
});

test("mobile navigation opens in a sheet", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Mobile only.");
  await page.getByRole("button", { name: "Open navigation" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("link", { name: "Overview" })).toHaveAttribute("aria-current", "page");
  // No horizontal scroll at mobile width.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
});
