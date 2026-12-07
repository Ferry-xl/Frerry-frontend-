import { describe, expect, it } from "vitest";
import { CONTRACTS, END_USERS } from "@/mocks/fixtures";
import { EMPTY_FILTERS, filterFormSchema, filtersFromSearch, filtersToSearch } from "./filters";

describe("transaction filters", () => {
  it("reads valid filters from the URL and normalises them", () => {
    const params = new URLSearchParams({ status: "failed", endUser: END_USERS[0].toLowerCase(), hash: "A".repeat(64), from: "2026-12-01" });
    expect(filtersFromSearch(params)).toEqual({ status: "failed", endUser: END_USERS[0], hash: "a".repeat(64), from: "2026-12-01" });
  });

  it("drops invalid or unknown URL values", () => {
    const params = new URLSearchParams({ status: "bogus", endUser: "GNOPE", contractId: CONTRACTS[0], evil: "1", from: "2026-12-05", to: "2026-12-01" });
    expect(filtersFromSearch(params)).toEqual({ contractId: CONTRACTS[0], from: "2026-12-05" });
  });

  it("validates the form", () => {
    const bad = filterFormSchema.safeParse({
      ...EMPTY_FILTERS,
      endUser: CONTRACTS[0],
      contractId: END_USERS[0],
      hash: "xyz",
      from: "2026-12-05",
      to: "2026-12-01",
    });
    expect(bad.success).toBe(false);
    const paths = bad.error!.issues.map((i) => i.path[0]);
    expect(paths).toEqual(expect.arrayContaining(["endUser", "contractId", "hash", "to"]));
  });

  it("writes only non-empty values to the URL", () => {
    expect(filtersToSearch({ ...EMPTY_FILTERS, status: "confirmed" }).toString()).toBe("status=confirmed");
  });
});
