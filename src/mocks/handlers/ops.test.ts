import { getResponse } from "msw";
import { describe, expect, it } from "vitest";
import { db } from "../db";
import { createHandlers } from ".";

const handlers = createHandlers({ base: "*/v1", strict: true });
const base = "http://mock.test/v1";

function as(userId: string, path: string, init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}) {
  const token = `tok_${userId}`;
  db.sessions.set(token, userId);
  const request = new Request(`${base}${path}`, {
    method: init.method ?? "GET",
    headers: { "content-type": "application/json", "x-csrf-token": "c", cookie: `relay_csrf=c; relay_session=${token}`, ...init.headers },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  return getResponse(handlers, request) as Promise<Response>;
}

const ops = (path: string, init?: Parameters<typeof as>[2]) => as("usr_ops", path, init);
const KEY = "0123456789abcdef-test";
const adjust = (body: unknown, key = KEY, tenant = "ten_umbrella") =>
  ops(`/ops/tenants/${tenant}/adjustments`, { method: "POST", body, headers: { "idempotency-key": key } });
const umbrella = () => db.tenants.find((t) => t.id === "ten_umbrella")!;

describe("operator access", () => {
  it("refuses tenant users, even owners", async () => {
    for (const path of ["/ops/summary", "/ops/tenants", "/ops/tenants/ten_acme", "/ops/sponsors", "/ops/audit"]) {
      expect((await as("usr_owner", path)).status).toBe(403);
    }
    expect((await as("usr_owner", "/ops/tenants/ten_acme/suspend", { method: "POST", body: { reason: "a long enough reason" } })).status).toBe(403);
  });

  it("summarises the platform and flags low balances", async () => {
    const s = await (await ops("/ops/summary")).json();
    expect(s.tenants).toEqual({ active: 3, suspended: 1 });
    expect(s.lowBudgetTenants.map((t: { id: string }) => t.id).sort()).toEqual(["ten_acme", "ten_umbrella"]);
    expect(s.lowSponsors.map((x: { id: string }) => x.id)).toEqual(["spn_3"]);
  });

  it("searches tenants by name or id and filters by status", async () => {
    const names = async (qs: string) => ((await (await ops(`/ops/tenants${qs}`)).json()) as { items: { name: string }[] }).items.map((t) => t.name);
    expect(await names("?q=glob")).toEqual(["Globex Pay"]);
    expect(await names("?q=TEN_ACME")).toEqual(["Acme Wallet"]);
    expect(await names("?status=suspended")).toEqual(["Initech Labs"]);
  });
});

describe("budget adjustments", () => {
  const credit = { amount: "2500000000", reason: "Goodwill for ticket 5512 outage" };

  it("credits, writes the ledger, the tenant's activity and the audit log", async () => {
    const before = umbrella().balance;
    const res = await adjust(credit);
    expect(res.status).toBe(201);
    expect(umbrella().balance).toBe(before + 2_500_000_000n);
    expect(umbrella().ledger[0]).toMatchObject({ type: "adjustment", amount: "2500000000", description: credit.reason });
    // The tenant sees Relay, not the operator.
    expect(umbrella().activity[0]).toMatchObject({ action: "budget.adjusted", actor: null, target: "+250 XLM", category: "budget" });
    expect(db.audit[0]).toMatchObject({ action: "budget.adjusted", actor: { email: "ops@relay.test" }, tenant: { id: "ten_umbrella" }, target: "+250 XLM" });
  });

  it("applies a retried request once and replays the response", async () => {
    const first = await adjust(credit);
    const balance = umbrella().balance;
    const again = await adjust(credit);
    expect(again.status).toBe(201);
    expect(again.headers.get("idempotent-replayed")).toBe("true");
    expect(await again.json()).toEqual(await first.json());
    expect(umbrella().balance).toBe(balance);
    expect(umbrella().ledger.filter((e) => e.description === credit.reason)).toHaveLength(1);
  });

  it("rejects a reused key with a different body, and a missing key", async () => {
    await adjust(credit);
    expect((await adjust({ ...credit, amount: "1" })).status).toBe(422);
    const noKey = await ops("/ops/tenants/ten_umbrella/adjustments", { method: "POST", body: credit });
    expect(noKey.status).toBe(400);
  });

  it("refuses debits below zero, zero amounts and short reasons", async () => {
    const debitAll = await adjust({ amount: (-(umbrella().balance + 1n)).toString(), reason: "Too large a correction" }, "key-debit-0000000");
    expect(debitAll.status).toBe(409);
    expect((await adjust({ amount: "0", reason: "Nothing at all here" }, "key-zero-00000000")).status).toBe(400);
    expect((await adjust({ amount: "10", reason: "short" }, "key-short-0000000")).status).toBe(400);
    expect((await adjust({ amount: "1.5", reason: "Not an integer amount" }, "key-float-0000000")).status).toBe(400);
  });
});

describe("tenant status", () => {
  it("suspends and reactivates with a reason, once each", async () => {
    const reason = { reason: "Fraud review, case 2291" };
    expect((await ops("/ops/tenants/ten_globex/suspend", { method: "POST", body: reason })).status).toBe(200);
    expect(db.tenants.find((t) => t.id === "ten_globex")).toMatchObject({ status: "suspended", suspendedReason: reason.reason });
    expect((await ops("/ops/tenants/ten_globex/suspend", { method: "POST", body: reason })).status).toBe(409);
    // Tenant members see it in their session.
    const session = await (await as("usr_globex", "/auth/session")).json();
    expect(session.tenant.status).toBe("suspended");

    expect((await ops("/ops/tenants/ten_globex/reactivate", { method: "POST", body: { reason: "Review cleared, case 2291" } })).status).toBe(200);
    expect(db.audit.slice(0, 2).map((e) => e.action)).toEqual(["tenant.reactivated", "tenant.suspended"]);
  });
});

describe("sponsor accounts", () => {
  it("never exposes secret keys", async () => {
    const text = await (await ops("/ops/sponsors")).text();
    expect(text).not.toMatch(/secret|"S[A-Z2-7]{55}"/i);
  });

  it("keeps at least one account active", async () => {
    const reason = { reason: "Rotating keys for maintenance" };
    expect((await ops("/ops/sponsors/spn_1/pause", { method: "POST", body: reason })).status).toBe(200);
    expect((await ops("/ops/sponsors/spn_2/pause", { method: "POST", body: reason })).status).toBe(200);
    const last = await ops("/ops/sponsors/spn_3/pause", { method: "POST", body: reason });
    expect(last.status).toBe(409);
    expect(((await last.json()) as { code: string }).code).toBe("last_active_sponsor");
    expect((await ops("/ops/sponsors/spn_4/resume", { method: "POST", body: reason })).status).toBe(200);
  });
});

describe("audit log", () => {
  it("filters by type and tenant", async () => {
    const list = async (qs: string) => ((await (await ops(`/ops/audit${qs}`)).json()) as { items: { action: string }[] }).items.map((e) => e.action);
    expect(await list("?type=sponsor")).toEqual(["sponsor.paused"]);
    expect(await list("?tenantId=ten_globex")).toEqual(["budget.adjusted"]);
    expect((await ops("/ops/audit?type=nope")).status).toBe(400);
  });
});
