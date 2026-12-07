import { describe, expect, it } from "vitest";
import { buildPolicy, CONTRACTS } from "@/mocks/fixtures";
import { diffPolicy, policyFormSchema, toFormValues, toUpdate } from "./schema";

const policy = buildPolicy(Date.parse("2026-12-01T00:00:00Z"));

describe("policy form mapping", () => {
  it("round-trips a policy through the form", () => {
    const values = toFormValues(policy);
    expect(values.maxFeePerTx).toBe("0.1");
    expect(values.dailySpendCap).toBe("100");
    const update = toUpdate(policyFormSchema.parse(values), policy.version);
    expect(update).toEqual({
      version: policy.version,
      allowedOperations: policy.allowedOperations,
      allowedContracts: policy.allowedContracts,
      maxFeePerTx: policy.maxFeePerTx,
      dailySpendCap: policy.dailySpendCap,
      perEndUser: policy.perEndUser,
      rateLimits: policy.rateLimits,
    });
    expect(diffPolicy(policy, update)).toEqual([]);
  });

  it("maps empty optional fields to no limit", () => {
    const values = { ...toFormValues(policy), dailySpendCap: "", endUserPerMinute: "" };
    const update = toUpdate(policyFormSchema.parse(values), 3);
    expect(update.dailySpendCap).toBeNull();
    expect(update.rateLimits.endUserPerMinute).toBeNull();
  });
});

describe("policy validation", () => {
  const errorsFor = (patch: Record<string, unknown>) => {
    const r = policyFormSchema.safeParse({ ...toFormValues(policy), ...patch });
    return r.success ? {} : Object.fromEntries(r.error.issues.map((i) => [i.path[0], i.message]));
  };

  it("rejects a max fee below the fee bump minimum", () => {
    expect(errorsFor({ maxFeePerTx: "0.00001" }).maxFeePerTx).toMatch(/at least 0\.0000200 XLM/);
    expect(errorsFor({ maxFeePerTx: "0.00002" }).maxFeePerTx).toBeUndefined();
  });

  it("rejects badly formed numbers", () => {
    const e = errorsFor({ dailySpendCap: "1,000", tenantPerMinute: "0", perUserDailyTransactions: "2.5" });
    expect(Object.keys(e)).toEqual(expect.arrayContaining(["dailySpendCap", "tenantPerMinute", "perUserDailyTransactions"]));
  });

  it("requires contracts when contract calls are allowed", () => {
    expect(errorsFor({ allowedContracts: [] }).allowedContracts).toMatch(/every contract call is rejected/);
    expect(errorsFor({ allowedContracts: [], allowedOperations: ["payment"] }).allowedContracts).toBeUndefined();
  });

  it("requires at least one operation type", () => {
    expect(errorsFor({ allowedOperations: [], allowedContracts: [] }).allowedOperations).toBeDefined();
  });
});

describe("diffPolicy", () => {
  it("describes each change in words", () => {
    const update = toUpdate(
      policyFormSchema.parse({
        ...toFormValues(policy),
        allowedOperations: ["invoke_host_function", "payment", "create_account"],
        allowedContracts: [{ value: CONTRACTS[0] }, { value: CONTRACTS[2] }],
        maxFeePerTx: "0.2",
        dailySpendCap: "",
      }),
      policy.version,
    );
    expect(diffPolicy(policy, update)).toEqual([
      { label: "Operation type", before: "Not allowed", after: "Allowed: Create account" },
      { label: "Operation type", before: "Allowed: Change trustline", after: "Not allowed" },
      { label: "Allowed contract", before: "—", after: `Added ${CONTRACTS[2]}` },
      { label: "Allowed contract", before: CONTRACTS[1], after: "Removed" },
      { label: "Maximum fee per transaction", before: "0.1000000 XLM", after: "0.2000000 XLM" },
      { label: "Daily spend cap", before: "100.0000000 XLM", after: "No limit" },
    ]);
  });
});
