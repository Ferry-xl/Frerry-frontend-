import { getResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "../db";
import { createHandlers } from ".";

// Strict handlers behave like the real backend should.
const handlers = createHandlers({ base: "*/v1", strict: true });
const base = "http://mock.test/v1";

function as(userId: string | null, path: string, init: { method?: string; body?: unknown } = {}) {
  const cookies = ["relay_csrf=c"];
  if (userId) {
    const token = `tok_${userId}`;
    db.sessions.set(token, userId);
    cookies.push(`relay_session=${token}`);
  }
  const request = new Request(`${base}${path}`, {
    method: init.method ?? "GET",
    headers: { "content-type": "application/json", "x-csrf-token": "c", cookie: cookies.join("; ") },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  return getResponse(handlers, request) as Promise<Response>;
}

describe("team rules", () => {
  beforeEach(() => db.sessions.clear());

  it("only owners can invite, change roles or remove", async () => {
    expect((await as("usr_dev", "/team/invites", { method: "POST", body: { email: "a@b.test", role: "viewer" } })).status).toBe(403);
    expect((await as("usr_dev", "/team/members/usr_viewer", { method: "PATCH", body: { role: "developer" } })).status).toBe(403);
    expect((await as("usr_viewer", "/team/members/usr_dev", { method: "DELETE" })).status).toBe(403);
    expect((await as("usr_dev", "/team/invites")).status).toBe(403);
    // Everyone on the team can see who is on it.
    expect((await as("usr_viewer", "/team/members")).status).toBe(200);
  });

  it("protects your own role and the last owner", async () => {
    expect((await as("usr_owner", "/team/members/usr_owner", { method: "PATCH", body: { role: "viewer" } })).status).toBe(409);
    expect((await as("usr_owner", "/team/members/usr_owner", { method: "DELETE" })).status).toBe(409);

    // With two owners, one owner can demote the other.
    expect((await as("usr_owner", "/team/members/usr_dev", { method: "PATCH", body: { role: "owner" } })).status).toBe(200);
    expect((await as("usr_dev", "/team/members/usr_owner", { method: "PATCH", body: { role: "viewer" } })).status).toBe(200);
    // usr_dev is now the only owner, and nobody can demote them.
    const res = await as("usr_dev", "/team/members/usr_dev", { method: "PATCH", body: { role: "viewer" } });
    expect(res.status).toBe(409);
  });

  it("removing a member ends their sessions", async () => {
    await as("usr_viewer", "/team/members");
    expect([...db.sessions.values()]).toContain("usr_viewer");
    expect((await as("usr_owner", "/team/members/usr_viewer", { method: "DELETE" })).status).toBe(204);
    expect([...db.sessions.values()]).not.toContain("usr_viewer");
    expect(db.users.some((u) => u.id === "usr_viewer")).toBe(false);
  });

  it("never lists invite tokens", async () => {
    const res = await as("usr_owner", "/team/invites");
    const text = await res.text();
    expect(text).not.toContain(db.invites[0].token);
    expect(text).not.toContain("token");
  });

  it("refuses duplicate invites and existing accounts", async () => {
    const dup = await as("usr_owner", "/team/invites", { method: "POST", body: { email: "riley@acme.test", role: "viewer" } });
    expect(dup.status).toBe(409);
    const member = await as("usr_owner", "/team/invites", { method: "POST", body: { email: "DEV@acme.test", role: "viewer" } });
    expect(((await member.json()) as { code: string }).code).toBe("already_member");
  });

  it("resending replaces the link", async () => {
    const oldToken = db.invites.find((i) => i.id === "inv_pending")!.token;
    const res = await as("usr_owner", "/team/invites/inv_pending/resend", { method: "POST" });
    const { acceptPath } = (await res.json()) as { acceptPath: string };
    expect(acceptPath).not.toContain(oldToken);
    expect((await as(null, `/invites/${oldToken}`)).status).toBe(404);
    expect((await as(null, acceptPath.replace("/invite/", "/invites/"))).status).toBe(200);
  });
});

describe("accepting an invite", () => {
  const pending = () => db.invites.find((i) => i.id === "inv_pending")!.token;

  it("shows a preview without signing in, and rejects expired links", async () => {
    const res = await as(null, `/invites/${pending()}`);
    expect(await res.json()).toMatchObject({ tenantName: "Acme Wallet", email: "riley@acme.test", role: "developer" });
    expect((await as(null, "/invites/invexpired0000000000000000000000")).status).toBe(410);
    expect((await as(null, "/invites/nope")).status).toBe(404);
  });

  it("creates the account, signs in and uses up the link", async () => {
    const token = pending();
    const weak = await as(null, `/invites/${token}/accept`, { method: "POST", body: { name: "Riley", password: "short" } });
    expect(weak.status).toBe(400);

    const res = await as(null, `/invites/${token}/accept`, { method: "POST", body: { name: "Riley", password: "a-long-enough-password" } });
    expect(res.status).toBe(200);
    expect(res.headers.getSetCookie().some((c) => c.startsWith("relay_session=") && c.includes("HttpOnly"))).toBe(true);
    expect(db.users.find((u) => u.email === "riley@acme.test")).toMatchObject({ role: "developer", tenantId: "ten_acme" });
    expect((await as(null, `/invites/${token}/accept`, { method: "POST", body: { name: "Riley", password: "a-long-enough-password" } })).status).toBe(404);
    expect(db.tenants[0].activity[0]).toMatchObject({ action: "invite.accepted", actor: { name: "Riley" } });
  });

  it("needs a CSRF token to accept", async () => {
    const res = (await getResponse(
      handlers,
      new Request(`${base}/invites/${pending()}/accept`, { method: "POST", body: JSON.stringify({ name: "x", password: "a-long-enough-password" }) }),
    )) as Response;
    expect(res.status).toBe(403);
  });
});

describe("settings and activity", () => {
  it("only owners change settings, and changes are logged", async () => {
    const body = {
      name: "Acme Pay",
      lowBalanceThreshold: "50000000",
      notifications: { lowBalanceEmail: false, failedWebhookEmail: true, weeklySummaryEmail: true },
    };
    expect((await as("usr_dev", "/tenant/settings", { method: "PATCH", body })).status).toBe(403);
    expect((await as("usr_owner", "/tenant/settings", { method: "PATCH", body })).status).toBe(200);
    expect(db.tenants[0]).toMatchObject({ name: "Acme Pay", lowBalanceThreshold: 50000000n });
    expect(db.tenants[0].activity[0]).toMatchObject({
      action: "settings.updated",
      detail: "Organisation name, Low balance alert, Low balance email, Weekly summary email",
    });
  });

  it("rejects bad settings", async () => {
    const res = await as("usr_owner", "/tenant/settings", { method: "PATCH", body: { name: " ", lowBalanceThreshold: "-1" } });
    expect(res.status).toBe(400);
    expect(Object.keys(((await res.json()) as { fields: object }).fields)).toEqual(["name", "lowBalanceThreshold"]);
  });

  it("records key changes and filters by category", async () => {
    await as("usr_dev", "/keys", { method: "POST", body: { label: "Audit me" } });
    const res = await as("usr_viewer", "/tenant/activity?category=keys");
    const { items } = (await res.json()) as { items: { action: string; target: string }[] };
    expect(items[0]).toMatchObject({ action: "key.created", target: "Audit me" });
    expect(items.every((e) => e.action.startsWith("key."))).toBe(true);
  });
});
