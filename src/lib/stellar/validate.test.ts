import { describe, expect, it } from "vitest";
import { CONTRACTS, END_USERS } from "@/mocks/fixtures";
import { accountAddressSchema, contractIdSchema, isAccountAddress, isContractId, isTxHash, shorten } from "./validate";

const G = END_USERS[0];
const C = CONTRACTS[0];

describe("Stellar validation", () => {
  it("accepts valid account addresses and rejects bad checksums or types", () => {
    expect(isAccountAddress(G)).toBe(true);
    expect(isAccountAddress(G.slice(0, -1) + (G.endsWith("A") ? "B" : "A"))).toBe(false);
    expect(isAccountAddress(C)).toBe(false);
    expect(isAccountAddress("GABC")).toBe(false);
  });

  it("accepts valid contract IDs only", () => {
    expect(isContractId(C)).toBe(true);
    expect(isContractId(G)).toBe(false);
  });

  it("normalises case and whitespace in schemas", () => {
    expect(accountAddressSchema.parse(`  ${G.toLowerCase()} `)).toBe(G);
    expect(contractIdSchema.safeParse(G).success).toBe(false);
  });

  it("checks transaction hashes", () => {
    expect(isTxHash("a".repeat(64))).toBe(true);
    expect(isTxHash("a".repeat(63))).toBe(false);
    expect(isTxHash("g".repeat(64))).toBe(false);
  });

  it("shortens long values", () => {
    expect(shorten(G, 4, 4)).toBe(`${G.slice(0, 4)}…${G.slice(-4)}`);
    expect(shorten("short")).toBe("short");
  });
});
