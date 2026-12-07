import { http, HttpResponse } from "msw";
import type { OperationType, Policy, PolicyUpdate } from "@/lib/api/types";
import { isContractId } from "@/lib/stellar/validate";
import { ALL_OPERATIONS, MIN_FEE_BUMP_STROOPS } from "@/features/policy/operations";
import { record } from "../activity";
import { db } from "../db";
import { error, guard, requireRole, type MockOptions } from "../http";

const isStroops = (v: unknown): v is string => typeof v === "string" && /^\d+$/.test(v);
const isPosInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v > 0;

/** Server-side validation, mirroring what the real backend must enforce. Returns field errors. */
function validate(p: PolicyUpdate): Record<string, string> {
  const errs: Record<string, string> = {};
  const ops = new Set(ALL_OPERATIONS.map((o) => o.value));
  if (!Array.isArray(p.allowedOperations) || p.allowedOperations.some((o) => !ops.has(o as OperationType))) errs.allowedOperations = "Unknown operation type.";
  if (!Array.isArray(p.allowedContracts) || p.allowedContracts.some((c) => !isContractId(c))) errs.allowedContracts = "Invalid contract ID.";
  if (!isStroops(p.maxFeePerTx) || BigInt(p.maxFeePerTx) < MIN_FEE_BUMP_STROOPS) errs.maxFeePerTx = "Maximum fee is below the network minimum.";
  if (p.dailySpendCap !== null && !isStroops(p.dailySpendCap)) errs.dailySpendCap = "Invalid amount.";
  if (p.perEndUser?.dailySpend !== null && !isStroops(p.perEndUser?.dailySpend)) errs["perEndUser.dailySpend"] = "Invalid amount.";
  if (p.perEndUser?.dailyTransactions !== null && !isPosInt(p.perEndUser?.dailyTransactions)) errs["perEndUser.dailyTransactions"] = "Invalid number.";
  if (!isPosInt(p.rateLimits?.tenantPerMinute)) errs["rateLimits.tenantPerMinute"] = "Invalid number.";
  if (p.rateLimits?.endUserPerMinute !== null && !isPosInt(p.rateLimits?.endUserPerMinute)) errs["rateLimits.endUserPerMinute"] = "Invalid number.";
  return errs;
}

export function policyHandlers(opts: MockOptions) {
  const b = opts.base;
  return [
    http.get(`${b}/policy`, ({ request }) => {
      const g = guard(request, opts, "tenant");
      if ("response" in g) return g.response;
      return HttpResponse.json<Policy>(db.tenants.find((t) => t.id === g.user.tenantId)!.policy);
    }),

    http.put(`${b}/policy`, async ({ request }) => {
      const g = guard(request, opts, "tenant");
      if ("response" in g) return g.response;
      const denied = requireRole(g.user, "owner");
      if (denied) return denied;
      const t = db.tenants.find((x) => x.id === g.user.tenantId)!;
      const body = (await request.json()) as PolicyUpdate;
      if (body.version !== t.policy.version) {
        return error(409, "version_conflict", "Someone else changed the policy while you were editing. Reload to see the latest version.");
      }
      const errs = validate(body);
      if (Object.keys(errs).length) return error(400, "invalid_policy", "Some policy values are not valid.", errs);
      t.policy = {
        ...body,
        allowedContracts: [...new Set(body.allowedContracts)],
        version: t.policy.version + 1,
        updatedAt: new Date().toISOString(),
        updatedBy: g.user.name,
      };
      record(g.user, "policy.updated", { target: `Version ${t.policy.version}` });
      return HttpResponse.json<Policy>(t.policy);
    }),
  ];
}
