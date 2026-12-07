import { http, HttpResponse } from "msw";
import type { ApiKey, ApiKeyWithSecret, RotateKeyResponse } from "@/lib/api/types";
import { record } from "../activity";
import { db, type MockTenant, type MockUser } from "../db";
import { error, guard, requireRole, type MockOptions } from "../http";

const BASE62 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
function base62(n: number) {
  const arr = new Uint8Array(n);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => BASE62[b % 62]).join("");
}

function issueKey(label: string, user: MockUser): ApiKeyWithSecret {
  const head = base62(8);
  const secret = `rly_live_${head}${base62(32)}`;
  const key: ApiKey = {
    id: `key_${base62(10)}`,
    label,
    prefix: `rly_live_${head}`,
    status: "active",
    createdAt: new Date().toISOString(),
    createdBy: user.name,
    lastUsedAt: null,
    expiresAt: null,
    revokedAt: null,
  };
  return { key, secret };
}

function validLabel(label: unknown): string | null {
  if (typeof label !== "string") return null;
  const t = label.trim();
  return t.length >= 1 && t.length <= 64 ? t : null;
}

/** Expire keys whose grace period has ended. */
function sweep(t: MockTenant) {
  const now = Date.now();
  for (const k of t.keys) {
    if (k.status === "expiring" && k.expiresAt && Date.parse(k.expiresAt) <= now) {
      k.status = "revoked";
      k.revokedAt = k.expiresAt;
    }
  }
}

export function keyHandlers(opts: MockOptions) {
  const b = opts.base;
  const tenantOf = (u: MockUser) => db.tenants.find((t) => t.id === u.tenantId)!;

  return [
    http.get(`${b}/keys`, ({ request }) => {
      const g = guard(request, opts, "tenant");
      if ("response" in g) return g.response;
      const t = tenantOf(g.user);
      sweep(t);
      return HttpResponse.json({ items: t.keys });
    }),

    http.post(`${b}/keys`, async ({ request }) => {
      const g = guard(request, opts, "tenant");
      if ("response" in g) return g.response;
      const denied = requireRole(g.user, "developer");
      if (denied) return denied;
      const label = validLabel(((await request.json()) as { label?: unknown }).label);
      if (!label) return error(400, "invalid_label", "Enter a label of up to 64 characters.", { label: "Enter a label of up to 64 characters." });
      const created = issueKey(label, g.user);
      tenantOf(g.user).keys.unshift(created.key);
      record(g.user, "key.created", { target: label });
      return HttpResponse.json(created, { status: 201 });
    }),

    http.patch(`${b}/keys/:id`, async ({ request, params }) => {
      const g = guard(request, opts, "tenant");
      if ("response" in g) return g.response;
      const denied = requireRole(g.user, "developer");
      if (denied) return denied;
      const key = tenantOf(g.user).keys.find((k) => k.id === params.id);
      if (!key) return error(404, "not_found", "Key not found.");
      const label = validLabel(((await request.json()) as { label?: unknown }).label);
      if (!label) return error(400, "invalid_label", "Enter a label of up to 64 characters.", { label: "Enter a label of up to 64 characters." });
      if (key.label !== label) record(g.user, "key.renamed", { target: label, detail: `was “${key.label}”` });
      key.label = label;
      return HttpResponse.json(key);
    }),

    http.delete(`${b}/keys/:id`, ({ request, params }) => {
      const g = guard(request, opts, "tenant");
      if ("response" in g) return g.response;
      const denied = requireRole(g.user, "developer");
      if (denied) return denied;
      const key = tenantOf(g.user).keys.find((k) => k.id === params.id);
      if (!key) return error(404, "not_found", "Key not found.");
      if (key.status === "revoked") return error(409, "already_revoked", "This key is already revoked.");
      key.status = "revoked";
      key.revokedAt = new Date().toISOString();
      key.expiresAt = null;
      record(g.user, "key.revoked", { target: key.label });
      return HttpResponse.json(key);
    }),

    http.post(`${b}/keys/:id/rotate`, async ({ request, params }) => {
      const g = guard(request, opts, "tenant");
      if ("response" in g) return g.response;
      const denied = requireRole(g.user, "developer");
      if (denied) return denied;
      const t = tenantOf(g.user);
      const old = t.keys.find((k) => k.id === params.id);
      if (!old) return error(404, "not_found", "Key not found.");
      if (old.status !== "active") return error(409, "not_active", "Only active keys can be rotated.");
      const { graceSeconds } = (await request.json()) as { graceSeconds?: number };
      if (![0, 3600, 86400].includes(graceSeconds ?? -1)) return error(400, "invalid_grace", "Choose a supported grace period.");

      const created = issueKey(old.label, g.user);
      if (graceSeconds === 0) {
        old.status = "revoked";
        old.revokedAt = new Date().toISOString();
      } else {
        old.status = "expiring";
        old.expiresAt = new Date(Date.now() + graceSeconds! * 1000).toISOString();
      }
      t.keys.unshift(created.key);
      record(g.user, "key.rotated", { target: old.label, detail: graceSeconds === 0 ? "old key revoked" : `old key works for ${graceSeconds! / 3600}h` });
      return HttpResponse.json<RotateKeyResponse>({ ...created, previous: old }, { status: 201 });
    }),
  ];
}
