import { z } from "zod";
import type { OperationType, Policy, PolicyUpdate } from "@/lib/api/types";
import { formatCount, formatXlm, parseXlm, stroopsToXlmInput } from "@/lib/stellar/format";
import { MIN_FEE_BUMP_STROOPS, operationLabel } from "./operations";

const XLM_MSG = "Enter an amount in XLM, with up to 7 decimal places.";
const INT_MSG = "Enter a whole number greater than 0.";

const xlm = (optional: boolean) =>
  z
    .string()
    .trim()
    .refine((v) => (optional && v === "") || parseXlm(v) !== null, XLM_MSG);
const int = (optional: boolean) =>
  z
    .string()
    .trim()
    .refine((v) => (optional && v === "") || /^[1-9]\d{0,8}$/.test(v), INT_MSG);

export const policyFormSchema = z
  .object({
    allowedOperations: z.array(z.string()).min(1, "Allow at least one operation type."),
    allowedContracts: z.array(z.object({ value: z.string() })),
    maxFeePerTx: xlm(false).refine(
      (v) => {
        const s = parseXlm(v);
        return s === null || s >= MIN_FEE_BUMP_STROOPS;
      },
      `Must be at least ${formatXlm(MIN_FEE_BUMP_STROOPS)}, the smallest fee a fee bump can pay.`,
    ),
    dailySpendCap: xlm(true),
    perUserDailySpend: xlm(true),
    perUserDailyTransactions: int(true),
    tenantPerMinute: int(false),
    endUserPerMinute: int(true),
  })
  .superRefine((v, ctx) => {
    if (v.allowedOperations.includes("invoke_host_function") && v.allowedContracts.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["allowedContracts"],
        message: "Add at least one contract. With an empty list, every contract call is rejected.",
      });
    }
  });

export type PolicyFormValues = z.infer<typeof policyFormSchema>;

const opt = (v: string | null) => (v === null ? "" : stroopsToXlmInput(v));
const optInt = (v: number | null) => (v === null ? "" : String(v));

export function toFormValues(p: Policy): PolicyFormValues {
  return {
    allowedOperations: [...p.allowedOperations],
    allowedContracts: p.allowedContracts.map((value) => ({ value })),
    maxFeePerTx: stroopsToXlmInput(p.maxFeePerTx),
    dailySpendCap: opt(p.dailySpendCap),
    perUserDailySpend: opt(p.perEndUser.dailySpend),
    perUserDailyTransactions: optInt(p.perEndUser.dailyTransactions),
    tenantPerMinute: String(p.rateLimits.tenantPerMinute),
    endUserPerMinute: optInt(p.rateLimits.endUserPerMinute),
  };
}

const stroopsOrNull = (v: string) => (v === "" ? null : parseXlm(v)!.toString());
const intOrNull = (v: string) => (v === "" ? null : Number(v));

/** Call only with values that passed policyFormSchema. */
export function toUpdate(v: PolicyFormValues, version: number): PolicyUpdate {
  return {
    version,
    allowedOperations: v.allowedOperations as OperationType[],
    allowedContracts: v.allowedContracts.map((c) => c.value),
    maxFeePerTx: parseXlm(v.maxFeePerTx)!.toString(),
    dailySpendCap: stroopsOrNull(v.dailySpendCap),
    perEndUser: { dailySpend: stroopsOrNull(v.perUserDailySpend), dailyTransactions: intOrNull(v.perUserDailyTransactions) },
    rateLimits: { tenantPerMinute: Number(v.tenantPerMinute), endUserPerMinute: intOrNull(v.endUserPerMinute) },
  };
}

export interface PolicyChange {
  label: string;
  before: string;
  after: string;
}

const xlmOrNone = (v: string | null, none = "No limit") => (v === null ? none : formatXlm(v));
const countOrNone = (v: number | null, unit: string) => (v === null ? "No limit" : `${formatCount(v)} ${unit}`);

/** Human-readable list of what will change, for the confirm step. */
export function diffPolicy(before: Policy, after: PolicyUpdate): PolicyChange[] {
  const changes: PolicyChange[] = [];
  const push = (label: string, a: string, b: string) => a !== b && changes.push({ label, before: a, after: b });

  const addedOps = after.allowedOperations.filter((o) => !before.allowedOperations.includes(o));
  const removedOps = before.allowedOperations.filter((o) => !after.allowedOperations.includes(o));
  for (const o of addedOps) changes.push({ label: "Operation type", before: "Not allowed", after: `Allowed: ${operationLabel(o)}` });
  for (const o of removedOps) changes.push({ label: "Operation type", before: `Allowed: ${operationLabel(o)}`, after: "Not allowed" });

  for (const c of after.allowedContracts.filter((c) => !before.allowedContracts.includes(c)))
    changes.push({ label: "Allowed contract", before: "—", after: `Added ${c}` });
  for (const c of before.allowedContracts.filter((c) => !after.allowedContracts.includes(c)))
    changes.push({ label: "Allowed contract", before: c, after: "Removed" });

  push("Maximum fee per transaction", formatXlm(before.maxFeePerTx), formatXlm(after.maxFeePerTx));
  push("Daily spend cap", xlmOrNone(before.dailySpendCap), xlmOrNone(after.dailySpendCap));
  push("Daily spend per end user", xlmOrNone(before.perEndUser.dailySpend), xlmOrNone(after.perEndUser.dailySpend));
  push(
    "Daily transactions per end user",
    countOrNone(before.perEndUser.dailyTransactions, "transactions"),
    countOrNone(after.perEndUser.dailyTransactions, "transactions"),
  );
  push(
    "Requests per minute (all users)",
    countOrNone(before.rateLimits.tenantPerMinute, "per minute"),
    countOrNone(after.rateLimits.tenantPerMinute, "per minute"),
  );
  push(
    "Requests per minute per end user",
    countOrNone(before.rateLimits.endUserPerMinute, "per minute"),
    countOrNone(after.rateLimits.endUserPerMinute, "per minute"),
  );
  return changes;
}
