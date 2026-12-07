import { http, HttpResponse } from "msw";
import type { WebhookConfig, WebhookDelivery } from "@/lib/api/types";
import { record } from "../activity";
import { db, randomToken, type MockUser } from "../db";
import { error, guard, paginate, requireRole, type MockOptions } from "../http";

const STATUSES = ["succeeded", "retrying", "failed", "pending"];

function newSecret() {
  return `whsec_${randomToken(16)}`;
}

export function webhookHandlers(opts: MockOptions) {
  const b = opts.base;
  const tenantOf = (u: MockUser) => db.tenants.find((t) => t.id === u.tenantId)!;

  return [
    http.get(`${b}/webhook`, ({ request }) => {
      const g = guard(request, opts, "tenant");
      if ("response" in g) return g.response;
      return HttpResponse.json<WebhookConfig>(tenantOf(g.user).webhook);
    }),

    http.put(`${b}/webhook`, async ({ request }) => {
      const g = guard(request, opts, "tenant");
      if ("response" in g) return g.response;
      const denied = requireRole(g.user, "developer");
      if (denied) return denied;
      const { url } = (await request.json()) as { url?: string | null };
      if (url !== null) {
        let parsed: URL | null = null;
        try {
          parsed = new URL(url ?? "");
        } catch {}
        if (!parsed || parsed.protocol !== "https:") return error(400, "invalid_url", "Enter an https:// URL.", { url: "Enter an https:// URL." });
        // The real backend must also block private and loopback hosts (SSRF).
        if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.)/.test(parsed.hostname))
          return error(400, "invalid_url", "Private and local addresses are not allowed.", { url: "Private and local addresses are not allowed." });
      }
      const t = tenantOf(g.user);
      t.webhook = { ...t.webhook, url: url ?? null, updatedAt: new Date().toISOString() };
      record(g.user, url ? "webhook.url_changed" : "webhook.url_removed", { target: url ?? null });
      return HttpResponse.json<WebhookConfig>(t.webhook);
    }),

    http.post(`${b}/webhook/secret/reveal`, ({ request }) => {
      const g = guard(request, opts, "tenant");
      if ("response" in g) return g.response;
      const denied = requireRole(g.user, "developer");
      if (denied) return denied;
      record(g.user, "webhook.secret_revealed");
      return HttpResponse.json({ secret: tenantOf(g.user).webhookSecret }, { headers: { "Cache-Control": "no-store" } });
    }),

    http.post(`${b}/webhook/secret/rotate`, ({ request }) => {
      const g = guard(request, opts, "tenant");
      if ("response" in g) return g.response;
      const denied = requireRole(g.user, "developer");
      if (denied) return denied;
      const t = tenantOf(g.user);
      t.webhookSecret = newSecret();
      t.webhook = { ...t.webhook, secretPrefix: t.webhookSecret.slice(0, 10), updatedAt: new Date().toISOString() };
      record(g.user, "webhook.secret_rotated");
      return HttpResponse.json({ secret: t.webhookSecret }, { headers: { "Cache-Control": "no-store" } });
    }),

    http.post(`${b}/webhook/test`, ({ request }) => {
      const g = guard(request, opts, "tenant");
      if ("response" in g) return g.response;
      const denied = requireRole(g.user, "developer");
      if (denied) return denied;
      const t = tenantOf(g.user);
      if (!t.webhook.url) return error(409, "no_url", "Set a webhook URL first.");
      const delivery: WebhookDelivery = {
        id: `dlv_${randomToken(6)}`,
        event: "test",
        status: "succeeded",
        responseCode: 200,
        attempt: 1,
        maxAttempts: 1,
        nextRetryAt: null,
        durationMs: 143,
        error: null,
        createdAt: new Date().toISOString(),
      };
      t.deliveries.unshift(delivery);
      return HttpResponse.json(delivery, { status: 201 });
    }),

    http.get(`${b}/webhook/deliveries`, ({ request }) => {
      const g = guard(request, opts, "tenant");
      if ("response" in g) return g.response;
      const url = new URL(request.url);
      const status = url.searchParams.get("status");
      if (status && !STATUSES.includes(status)) return error(400, "invalid_status", "Unknown status.");
      const items = tenantOf(g.user).deliveries.filter((d) => !status || d.status === status);
      return HttpResponse.json(paginate(items, url, 20));
    }),

    http.post(`${b}/webhook/deliveries/:id/retry`, ({ request, params }) => {
      const g = guard(request, opts, "tenant");
      if ("response" in g) return g.response;
      const denied = requireRole(g.user, "developer");
      if (denied) return denied;
      const d = tenantOf(g.user).deliveries.find((x) => x.id === params.id);
      if (!d) return error(404, "not_found", "Delivery not found.");
      if (d.status === "succeeded") return error(409, "already_delivered", "This delivery already succeeded.");
      Object.assign(d, { status: "pending", nextRetryAt: new Date().toISOString(), error: null });
      return HttpResponse.json(d);
    }),
  ];
}
