import { describe, expect, it } from "vitest";
import {
  formatAssetAmount,
  formatFiatEstimate,
  formatPercent,
  formatXlm,
  parseXlm,
  sep7PayUri,
  stroopsToXlmInput,
  stroopsToXlmNumber,
  toStroops,
} from "./format";

describe("formatXlm", () => {
  it("always shows 7 decimal places", () => {
    expect(formatXlm("10000000")).toBe("1.0000000 XLM");
    expect(formatXlm("1")).toBe("0.0000001 XLM");
    expect(formatXlm("0")).toBe("0.0000000 XLM");
  });

  it("groups thousands and handles large values without float error", () => {
    expect(formatXlm("12345678901234567")).toBe("1,234,567,890.1234567 XLM");
  });

  it("formats negatives and can omit the unit", () => {
    expect(formatXlm(-15_000_000n)).toBe("−1.5000000 XLM");
    expect(formatXlm("15000000", { unit: false })).toBe("1.5000000");
  });

  it("rejects non-integer stroop strings", () => {
    expect(() => toStroops("1.5")).toThrow();
    expect(() => toStroops("abc")).toThrow();
  });
});

describe("estimates", () => {
  it("labels fiat values as approximate", () => {
    expect(formatFiatEstimate("100000000", "0.2143", "GBP")).toBe("≈ £2.14");
  });

  it("converts stroops to a number for charts", () => {
    expect(stroopsToXlmNumber("25000000")).toBe(2.5);
  });

  it("formats percentages to one decimal place", () => {
    expect(formatPercent(0.9734)).toBe("97.3%");
  });
});

describe("deposits", () => {
  it("formats other assets to 7 dp", () => {
    expect(formatAssetAmount("125000000", "USDC")).toBe("12.5000000 USDC");
  });

  it("builds a SEP-7 pay URI with memo and asset", () => {
    const uri = sep7PayUri({ destination: "GDEST", memo: "42", memoType: "MEMO_ID", assetCode: "USDC", assetIssuer: "GISSUER" });
    expect(uri).toBe("web+stellar:pay?destination=GDEST&memo=42&memo_type=MEMO_ID&asset_code=USDC&asset_issuer=GISSUER");
    expect(sep7PayUri({ destination: "GDEST", memo: "42", memoType: "MEMO_ID", assetCode: "XLM", assetIssuer: null })).not.toContain("asset_code");
  });
});

describe("XLM input", () => {
  it("parses amounts to stroops without float error", () => {
    expect(parseXlm("1")).toBe(10_000_000n);
    expect(parseXlm("0.1")).toBe(1_000_000n);
    expect(parseXlm(" 12.0000001 ")).toBe(120_000_001n);
  });

  it.each(["", "1.", ".5", "1.12345678", "-1", "1,000", "abc", "1e3"])("rejects %j", (v) => {
    expect(parseXlm(v)).toBeNull();
  });

  it("round-trips to a plain input string", () => {
    expect(stroopsToXlmInput("1000000")).toBe("0.1");
    expect(stroopsToXlmInput("10000000000")).toBe("1000");
    expect(stroopsToXlmInput("120000001")).toBe("12.0000001");
  });
});
