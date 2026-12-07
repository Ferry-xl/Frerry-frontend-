import { expect, test, type Page } from "@playwright/test";
import { expectNoA11yViolations, signIn } from "./helpers";

const noHorizontalScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);

async function signInAsOwner(page: Page) {
  await signIn(page, "owner@acme.test");
  await expect(page.getByRole("heading", { name: "Overview", level: 1 })).toBeVisible();
}

test.describe("team", () => {
  test("invite, accept in a new browser, then remove and sign them out", async ({ page, browser, isMobile }) => {
    test.skip(isMobile, "Writes shared mock state; covered on desktop.");
    const stamp = Date.now();
    const email = `e2e-${stamp}@acme.test`;
    const name = `E2E Invitee ${stamp}`;
    await signInAsOwner(page);
    await page.goto("/team");
    await page.getByRole("button", { name: "Invite member" }).click();
    const invite = page.getByRole("dialog", { name: "Invite a team member" });
    await invite.getByLabel("Email").fill(email);
    await invite.getByLabel(/^Viewer/).check();
    await invite.getByRole("button", { name: "Send invitation" }).click();

    const sent = page.getByRole("dialog", { name: "Invitation sent" });
    const link = await sent.getByRole("textbox", { name: "Invitation link" }).inputValue();
    await sent.getByRole("button", { name: "Done" }).click();
    await expect(page.getByRole("cell", { name: email, exact: true })).toBeVisible();

    // The invitee has no session.
    const guest = await browser.newContext();
    const invitee = await guest.newPage();
    await invitee.goto(link);
    await expect(invitee.getByText(/invited you to join/)).toContainText("Acme Wallet as viewer");
    await invitee.getByLabel("Your name").fill(name);
    await invitee.getByLabel("Password", { exact: true }).fill("a-long-e2e-passphrase");
    await invitee.getByLabel("Confirm password").fill("a-long-e2e-passphrase");
    await invitee.getByRole("button", { name: "Join team" }).click();
    await expect(invitee.getByRole("heading", { name: "Overview", level: 1 })).toBeVisible();

    // The link is single use.
    const reuse = await guest.newPage();
    await reuse.goto(link);
    await expect(reuse.getByText("Invitation unavailable")).toBeVisible();

    await page.reload();
    await expect(page.getByRole("cell", { name: email, exact: true })).toBeHidden();
    await page.getByRole("button", { name: `Actions for ${name}` }).click();
    await page.getByRole("menuitem", { name: "Remove from team" }).click();
    await page.getByRole("button", { name: "Remove member" }).click();
    await expect(page.getByText(name, { exact: true })).toBeHidden();

    // The cookie still exists, so the page starts streaming before the layout finds no session and
    // redirects. Playwright can report that replaced navigation as aborted; the redirect is what matters.
    await invitee.goto("/transactions").catch(() => undefined);
    await expect(invitee).toHaveURL(/\/login/);
    await guest.close();
  });

  test("team page is accessible", async ({ page }) => {
    await signInAsOwner(page);
    await page.goto("/team");
    await expect(page.getByRole("heading", { name: "Invitations" })).toBeVisible();
    await expect(page.getByText("Sam Developer")).toBeVisible();
    await expectNoA11yViolations(page);
    await noHorizontalScroll(page);
  });

  test("an unknown invitation link explains itself and is accessible", async ({ page }) => {
    await page.goto("/invite/not-a-real-token");
    await expect(page.getByText(/This invitation link is not valid/)).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test("developers cannot invite through the API", async ({ page }) => {
    await signIn(page, "dev@acme.test");
    await page.getByLabel("Authentication code").fill("123456");
    await page.getByRole("button", { name: "Verify" }).click();
    await expect(page.getByRole("heading", { name: "Overview", level: 1 })).toBeVisible();
    const status = await page.evaluate(async () => {
      const csrf =
        document.cookie
          .split("; ")
          .find((c) => c.startsWith("relay_csrf="))
          ?.split("=")[1] ?? "";
      const res = await fetch("/api/team/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
        body: JSON.stringify({ email: "sneaky@acme.test", role: "owner" }),
      });
      return res.status;
    });
    expect(status).toBe(403);
  });
});

test.describe("settings and activity", () => {
  test("a settings change shows up in the activity log", async ({ page, isMobile }) => {
    test.skip(isMobile, "Writes shared mock state; covered on desktop.");
    await signInAsOwner(page);
    await page.goto("/settings");
    await page.getByLabel("Weekly summary email").click();
    await page.getByRole("button", { name: "Save settings" }).click();
    await expect(page.getByText("Settings saved.")).toBeVisible();

    await page.goto("/activity");
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await expect(page.getByRole("row").nth(1)).toContainText("Changed organisation settings: Weekly summary email");
    await expect(page.getByRole("row").nth(1)).toContainText("Alex Owner");
  });

  test("settings and activity pages are accessible", async ({ page }) => {
    await signInAsOwner(page);
    await page.goto("/settings");
    await expect(page.getByLabel("Organisation name")).toHaveValue(/.+/);
    await expectNoA11yViolations(page);
    await noHorizontalScroll(page);

    await page.goto("/activity");
    await expect(page.getByRole("table")).toBeVisible();
    await expectNoA11yViolations(page);
    await noHorizontalScroll(page);
  });
});
