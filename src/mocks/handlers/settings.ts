import { http, HttpResponse } from "msw";
import type { ActivityCategory, NotificationSettings, TenantSettings, TenantSettingsUpdate } from "@/lib/api/types";
import { record } from "../activity";
import { db, type MockTenant } from "../db";
import { error, guard, paginate, requireRole, type MockOptions } from "../http";

const CATEGORIES: ActivityCategory[] = ["team", "keys", "policy", "webhooks", "budget", "settings", "security"];
const NOTIFICATION_KEYS: (keyof NotificationSettings)[] = ["lowBalanceEmail", "failedWebhookEmail", "weeklySummaryEmail"];
const FIELD_LABEL: Record<string, string> = {
  name: "Organisation name",
  lowBalanceThreshold: "Low balance alert",
  lowBalanceEmail: "Low balance email",
  failedWebhookEmail: "Failing webhook email",
  weeklySummaryEmail: "Weekly summary email",
};

const toSettings = (t: MockTenant): TenantSettings => ({
  name: t.name,
  lowBalanceThreshold: t.lowBalanceThreshold.toString(),
  notifications: { ...t.notifications },
  updatedAt: t.settingsUpdatedAt,
});

export function settingsHandlers(opts: MockOptions) {
  const b = opts.base;
  const tenantOf = (tenantId: string | null) => db.tenants.find((t) => t.id === tenantId)!;

  return [
    http.get(`${b}/tenant/settings`, ({ request }) => {
      const g = guard(request, opts, "tenant");
      if ("response" in g) return g.response;
      return HttpResponse.json<TenantSettings>(toSettings(tenantOf(g.user.tenantId)));
    }),

    http.patch(`${b}/tenant/settings`, async ({ request }) => {
      const g = guard(request, opts, "tenant");
      if ("response" in g) return g.response;
      const denied = requireRole(g.user, "owner");
      if (denied) return denied;
      const body = (await request.json()) as TenantSettingsUpdate;
      const fields: Record<string, string> = {};
      const name = body.name?.trim();
      if (body.name !== undefined && (!name || name.length > 64)) fields.name = "Enter a name of up to 64 characters.";
      if (body.lowBalanceThreshold !== undefined && !/^\d{1,18}$/.test(body.lowBalanceThreshold))
        fields.lowBalanceThreshold = "Enter an amount in XLM of 0 or more.";
      if (body.notifications !== undefined && !NOTIFICATION_KEYS.every((k) => typeof body.notifications![k] === "boolean"))
        fields.notifications = "Send every notification setting.";
      if (Object.keys(fields).length) return error(400, "invalid_settings", "Some settings are not valid.", fields);

      const t = tenantOf(g.user.tenantId);
      const changed: string[] = [];
      if (name !== undefined && name !== t.name) {
        changed.push(FIELD_LABEL.name);
        t.name = name;
      }
      if (body.lowBalanceThreshold !== undefined && BigInt(body.lowBalanceThreshold) !== t.lowBalanceThreshold) {
        changed.push(FIELD_LABEL.lowBalanceThreshold);
        t.lowBalanceThreshold = BigInt(body.lowBalanceThreshold);
      }
      if (body.notifications) {
        for (const k of NOTIFICATION_KEYS) if (body.notifications[k] !== t.notifications[k]) changed.push(FIELD_LABEL[k]);
        t.notifications = { ...body.notifications };
      }
      if (changed.length) {
        t.settingsUpdatedAt = new Date().toISOString();
        record(g.user, "settings.updated", { detail: changed.join(", ") });
      }
      return HttpResponse.json<TenantSettings>(toSettings(t));
    }),

    http.get(`${b}/tenant/activity`, ({ request }) => {
      const g = guard(request, opts, "tenant");
      if ("response" in g) return g.response;
      const url = new URL(request.url);
      const category = url.searchParams.get("category");
      if (category && !CATEGORIES.includes(category as ActivityCategory)) return error(400, "invalid_category", "Unknown category.");
      const items = tenantOf(g.user.tenantId).activity.filter((e) => !category || e.category === category);
      return HttpResponse.json(paginate(items, url, 20));
    }),
  ];
}
