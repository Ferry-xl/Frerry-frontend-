import type { ActivityCategory, ActivityEvent } from "@/lib/api/types";
import { db, randomToken, type MockUser } from "./db";

const CATEGORY: Record<string, ActivityCategory> = {
  member: "team",
  invite: "team",
  key: "keys",
  policy: "policy",
  webhook: "webhooks",
  deposit: "budget",
  budget: "budget",
  tenant: "settings",
  settings: "settings",
  totp: "security",
};

/** Append to the tenant's activity log. Users without a tenant (operators) are not recorded here. */
export function record(user: MockUser | null, action: string, opts: { tenantId?: string; target?: string | null; detail?: string | null } = {}) {
  const tenantId = opts.tenantId ?? user?.tenantId;
  const tenant = db.tenants.find((t) => t.id === tenantId);
  if (!tenant) return;
  const event: ActivityEvent = {
    id: `act_${randomToken(6)}`,
    category: CATEGORY[action.split(".")[0]] ?? "settings",
    action,
    actor: user ? { name: user.name, email: user.email } : null,
    target: opts.target ?? null,
    detail: opts.detail ?? null,
    createdAt: new Date().toISOString(),
  };
  tenant.activity.unshift(event);
}
