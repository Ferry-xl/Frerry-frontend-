import { http, HttpResponse } from "msw";
import type {
  AuditEvent,
  AuditType,
  BudgetAdjustmentResult,
  LedgerEntry,
  OpsSummary,
  OpsTenant,
  OpsTenantDetail,
  SponsorAccount,
  TeamMember,
} from "@/lib/api/types";
import { stroopsToXlmInput } from "@/lib/stellar/format";
import { record } from "../activity";
import { db, randomToken, type MockTenant, type MockUser } from "../db";
import { error, guard, paginate, type MockOptions } from "../http";

const MAX_ADJUSTMENT = 1_000_000n * 10_000_000n; // 1,000,000 XLM
const MIN_REASON = 10;
const MAX_REASON = 500;
const AUDIT_TYPES: AuditType[] = ["budget", "tenant", "sponsor"];

/** "+250 XLM" / "-0.5 XLM" */
export function signedXlm(stroops: bigint): string {
  const abs = stroops < 0n ? -stroops : stroops;
  return `${stroops < 0n ? "-" : "+"}${stroopsToXlmInput(abs)} XLM`;
}

const memberCount = (t: MockTenant) => db.users.filter((u) => u.tenantId === t.id).length;

function toOpsTenant(t: MockTenant): OpsTenant {
  return {
    id: t.id,
    name: t.name,
    status: t.status,
    balance: t.balance.toString(),
    lowBalanceThreshold: t.lowBalanceThreshold.toString(),
    txCountMonth: t.txCountMonth,
    successRate: t.successRate,
    memberCount: memberCount(t),
    createdAt: t.createdAt,
    suspendedReason: t.suspendedReason,
  };
}

function toDetail(t: MockTenant): OpsTenantDetail {
  const month = new Date().toISOString().slice(0, 7);
  const spendMonth = t.dailySpend.filter((p) => p.date.startsWith(month)).reduce((sum, p) => sum + BigInt(p.stroops), 0n);
  const members: TeamMember[] = db.users
    .filter((u) => u.tenantId === t.id)
    .map((u) => ({ id: u.id, name: u.name, email: u.email, role: u.role!, totpEnabled: u.totpEnabled, joinedAt: u.joinedAt, lastActiveAt: u.lastActiveAt }));
  return { ...toOpsTenant(t), spendMonth: spendMonth.toString(), depositMemo: t.depositMemo, members };
}

function readReason(body: { reason?: unknown }): string | Response {
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (reason.length < MIN_REASON || reason.length > MAX_REASON) {
    const msg = `Give a reason of ${MIN_REASON} to ${MAX_REASON} characters.`;
    return error(400, "invalid_reason", msg, { reason: msg });
  }
  return reason;
}

function audit(user: MockUser, e: Omit<AuditEvent, "id" | "actor" | "createdAt">) {
  db.audit.unshift({ ...e, id: `aud_${randomToken(6)}`, actor: { name: user.name, email: user.email }, createdAt: new Date().toISOString() });
}

export function opsHandlers(opts: MockOptions) {
  const b = opts.base;
  const findTenant = (id: unknown) => db.tenants.find((t) => t.id === id);

  return [
    http.get(`${b}/ops/summary`, ({ request }) => {
      const g = guard(request, opts, "operator");
      if ("response" in g) return g.response;
      const active = db.tenants.filter((t) => t.status === "active");
      const lowBudgetTenants = active
        .filter((t) => t.balance < t.lowBalanceThreshold)
        .map((t) => ({ id: t.id, name: t.name, balance: t.balance.toString(), lowBalanceThreshold: t.lowBalanceThreshold.toString() }));
      const lowSponsors = db.sponsors
        .filter((s) => s.status === "active" && BigInt(s.balance) < BigInt(s.minBalance))
        .map((s) => ({ id: s.id, label: s.label, balance: s.balance, minBalance: s.minBalance }));
      return HttpResponse.json<OpsSummary>({
        tenants: { active: active.length, suspended: db.tenants.length - active.length },
        lowBudgetTenants,
        sponsors: {
          active: db.sponsors.filter((s) => s.status === "active").length,
          paused: db.sponsors.filter((s) => s.status === "paused").length,
          totalBalance: db.sponsors.reduce((sum, s) => sum + BigInt(s.balance), 0n).toString(),
        },
        lowSponsors,
        txLast24h: db.sponsors.reduce((sum, s) => sum + s.txLast24h, 0),
      });
    }),

    http.get(`${b}/ops/tenants`, ({ request }) => {
      const g = guard(request, opts, "operator");
      if ("response" in g) return g.response;
      const url = new URL(request.url);
      const q = url.searchParams.get("q")?.trim().toLowerCase() ?? "";
      const status = url.searchParams.get("status");
      if (status && status !== "active" && status !== "suspended") return error(400, "invalid_status", "Unknown status.");
      const items = db.tenants
        .filter((t) => (!q || t.name.toLowerCase().includes(q) || t.id.toLowerCase().includes(q)) && (!status || t.status === status))
        .sort((a, c) => a.name.localeCompare(c.name))
        .map(toOpsTenant);
      return HttpResponse.json(paginate(items, url, 25));
    }),

    http.get(`${b}/ops/tenants/:id`, ({ request, params }) => {
      const g = guard(request, opts, "operator");
      if ("response" in g) return g.response;
      const t = findTenant(params.id);
      if (!t) return error(404, "not_found", "Tenant not found.");
      return HttpResponse.json<OpsTenantDetail>(toDetail(t));
    }),

    http.get(`${b}/ops/tenants/:id/ledger`, ({ request, params }) => {
      const g = guard(request, opts, "operator");
      if ("response" in g) return g.response;
      const t = findTenant(params.id);
      if (!t) return error(404, "not_found", "Tenant not found.");
      return HttpResponse.json(paginate(t.ledger, new URL(request.url), 10));
    }),

    http.post(`${b}/ops/tenants/:id/adjustments`, async ({ request, params }) => {
      const g = guard(request, opts, "operator");
      if ("response" in g) return g.response;
      const key = request.headers.get("idempotency-key");
      if (!key || key.length < 16 || key.length > 128) return error(400, "idempotency_key_required", "Send an Idempotency-Key header.");
      const raw = await request.text();
      const scoped = `${g.user.id}:${params.id}:${key}`;
      const seen = db.idempotency.get(scoped);
      if (seen) {
        if (seen.request !== raw) return error(422, "idempotency_mismatch", "This Idempotency-Key was already used for a different request.");
        return HttpResponse.json(seen.body as BudgetAdjustmentResult, { status: seen.status, headers: { "Idempotent-Replayed": "true" } });
      }

      const t = findTenant(params.id);
      if (!t) return error(404, "not_found", "Tenant not found.");
      const body = JSON.parse(raw || "{}") as { amount?: unknown; reason?: unknown };
      const amountMsg = "Enter a non-zero amount of up to 1,000,000 XLM.";
      if (typeof body.amount !== "string" || !/^-?\d{1,20}$/.test(body.amount)) return error(400, "invalid_amount", amountMsg, { amount: amountMsg });
      const amount = BigInt(body.amount);
      if (amount === 0n || amount > MAX_ADJUSTMENT || amount < -MAX_ADJUSTMENT) return error(400, "invalid_amount", amountMsg, { amount: amountMsg });
      const reason = readReason(body);
      if (reason instanceof Response) return reason;
      if (t.balance + amount < 0n)
        return error(409, "insufficient_balance", `A debit cannot take the balance below zero. The balance is ${stroopsToXlmInput(t.balance)} XLM.`);

      t.balance += amount;
      const entry: LedgerEntry = {
        id: `led_${randomToken(6)}`,
        type: "adjustment",
        amount: amount.toString(),
        balanceAfter: t.balance.toString(),
        description: reason,
        txHash: null,
        createdAt: new Date().toISOString(),
      };
      t.ledger.unshift(entry);
      // The tenant sees "Relay" as the actor, not the operator's name.
      record(null, "budget.adjusted", { tenantId: t.id, target: signedXlm(amount), detail: reason });
      audit(g.user, { type: "budget", action: "budget.adjusted", tenant: { id: t.id, name: t.name }, target: signedXlm(amount), reason });

      const result: BudgetAdjustmentResult = { entry, balance: t.balance.toString() };
      db.idempotency.set(scoped, { status: 201, body: result, request: raw });
      return HttpResponse.json(result, { status: 201 });
    }),

    http.post(`${b}/ops/tenants/:id/suspend`, async ({ request, params }) => {
      const g = guard(request, opts, "operator");
      if ("response" in g) return g.response;
      const t = findTenant(params.id);
      if (!t) return error(404, "not_found", "Tenant not found.");
      const reason = readReason((await request.json()) as { reason?: unknown });
      if (reason instanceof Response) return reason;
      if (t.status === "suspended") return error(409, "already_suspended", "This tenant is already suspended.");
      t.status = "suspended";
      t.suspendedReason = reason;
      record(null, "tenant.suspended", { tenantId: t.id, detail: reason });
      audit(g.user, { type: "tenant", action: "tenant.suspended", tenant: { id: t.id, name: t.name }, target: null, reason });
      return HttpResponse.json<OpsTenantDetail>(toDetail(t));
    }),

    http.post(`${b}/ops/tenants/:id/reactivate`, async ({ request, params }) => {
      const g = guard(request, opts, "operator");
      if ("response" in g) return g.response;
      const t = findTenant(params.id);
      if (!t) return error(404, "not_found", "Tenant not found.");
      const reason = readReason((await request.json()) as { reason?: unknown });
      if (reason instanceof Response) return reason;
      if (t.status === "active") return error(409, "not_suspended", "This tenant is not suspended.");
      t.status = "active";
      t.suspendedReason = null;
      record(null, "tenant.reactivated", { tenantId: t.id, detail: reason });
      audit(g.user, { type: "tenant", action: "tenant.reactivated", tenant: { id: t.id, name: t.name }, target: null, reason });
      return HttpResponse.json<OpsTenantDetail>(toDetail(t));
    }),

    http.get(`${b}/ops/sponsors`, ({ request }) => {
      const g = guard(request, opts, "operator");
      if ("response" in g) return g.response;
      return HttpResponse.json<{ items: SponsorAccount[] }>({ items: db.sponsors });
    }),

    http.post(`${b}/ops/sponsors/:id/pause`, async ({ request, params }) => {
      const g = guard(request, opts, "operator");
      if ("response" in g) return g.response;
      const s = db.sponsors.find((x) => x.id === params.id);
      if (!s) return error(404, "not_found", "Sponsor account not found.");
      const reason = readReason((await request.json()) as { reason?: unknown });
      if (reason instanceof Response) return reason;
      if (s.status === "paused") return error(409, "already_paused", "This account is already paused.");
      if (db.sponsors.filter((x) => x.status === "active").length <= 1)
        return error(409, "last_active_sponsor", "At least one sponsor account must stay active, or Relay cannot sponsor any transactions.");
      // In-flight fee bumps still settle; the account just stops receiving new ones.
      Object.assign(s, { status: "paused", pausedReason: reason });
      audit(g.user, { type: "sponsor", action: "sponsor.paused", tenant: null, target: s.label, reason });
      return HttpResponse.json(s);
    }),

    http.post(`${b}/ops/sponsors/:id/resume`, async ({ request, params }) => {
      const g = guard(request, opts, "operator");
      if ("response" in g) return g.response;
      const s = db.sponsors.find((x) => x.id === params.id);
      if (!s) return error(404, "not_found", "Sponsor account not found.");
      const reason = readReason((await request.json()) as { reason?: unknown });
      if (reason instanceof Response) return reason;
      if (s.status === "active") return error(409, "not_paused", "This account is not paused.");
      Object.assign(s, { status: "active", pausedReason: null });
      audit(g.user, { type: "sponsor", action: "sponsor.resumed", tenant: null, target: s.label, reason });
      return HttpResponse.json(s);
    }),

    http.get(`${b}/ops/audit`, ({ request }) => {
      const g = guard(request, opts, "operator");
      if ("response" in g) return g.response;
      const url = new URL(request.url);
      const type = url.searchParams.get("type");
      const tenantId = url.searchParams.get("tenantId");
      if (type && !AUDIT_TYPES.includes(type as AuditType)) return error(400, "invalid_type", "Unknown type.");
      const items = db.audit.filter((e) => (!type || e.type === type) && (!tenantId || e.tenant?.id === tenantId));
      return HttpResponse.json(paginate(items, url, 20));
    }),
  ];
}
