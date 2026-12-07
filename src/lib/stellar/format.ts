/** 1 XLM = 10^7 stroops. Amounts travel as integer stroop strings. */
export const STROOPS_PER_XLM = 10_000_000n;
const DECIMALS = 7;

/** Parse an integer stroop string or bigint. Throws on non-integers. */
export function toStroops(value: string | bigint): bigint {
  if (typeof value === "bigint") return value;
  if (!/^-?\d+$/.test(value)) throw new Error(`Invalid stroop amount: ${value}`);
  return BigInt(value);
}

/** Format stroops as XLM to exactly 7 decimal places, e.g. "1,234.5000000 XLM". */
export function formatXlm(value: string | bigint, opts: { unit?: boolean } = {}): string {
  const { unit = true } = opts;
  const stroops = toStroops(value);
  const negative = stroops < 0n;
  const abs = negative ? -stroops : stroops;
  const whole = (abs / STROOPS_PER_XLM).toLocaleString("en-GB");
  const frac = (abs % STROOPS_PER_XLM).toString().padStart(DECIMALS, "0");
  return `${negative ? "−" : ""}${whole}.${frac}${unit ? " XLM" : ""}`;
}

/** Stroops to a JS number of XLM. Lossy: for charts and estimates only. */
export function stroopsToXlmNumber(value: string | bigint): number {
  return Number(toStroops(value)) / Number(STROOPS_PER_XLM);
}

/** Fiat estimate from a decimal price string. Display only, never for accounting. */
export function formatFiatEstimate(stroops: string | bigint, pricePerXlm: string, currency: string): string {
  const amount = stroopsToXlmNumber(stroops) * Number(pricePerXlm);
  return `≈ ${new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(amount)}`;
}

export function formatPercent(ratio: number): string {
  return new Intl.NumberFormat("en-GB", {
    style: "percent",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(ratio);
}

export function formatCount(n: number): string {
  return new Intl.NumberFormat("en-GB").format(n);
}

/** Any classic Stellar asset amount (7 dp base units), e.g. "12.5000000 USDC". */
export function formatAssetAmount(value: string | bigint, code: string): string {
  return `${formatXlm(value, { unit: false })} ${code}`;
}

/** SEP-7 payment URI so wallets pre-fill destination, asset and memo. */
export function sep7PayUri(opts: {
  destination: string;
  memo: string;
  memoType: "MEMO_ID" | "MEMO_TEXT";
  assetCode?: string;
  assetIssuer?: string | null;
}): string {
  const params = new URLSearchParams({ destination: opts.destination, memo: opts.memo, memo_type: opts.memoType });
  if (opts.assetCode && opts.assetIssuer) {
    params.set("asset_code", opts.assetCode);
    params.set("asset_issuer", opts.assetIssuer);
  }
  return `web+stellar:pay?${params.toString()}`;
}

/** Parse a user-typed XLM amount ("1", "0.5", "12.0000001") to stroops. Null if invalid. */
export function parseXlm(input: string): bigint | null {
  const m = /^(\d{1,12})(?:\.(\d{1,7}))?$/.exec(input.trim());
  if (!m) return null;
  return BigInt(m[1]) * STROOPS_PER_XLM + BigInt((m[2] ?? "").padEnd(DECIMALS, "0"));
}

/** Stroops to a plain, ungrouped XLM string for form inputs, trailing zeros trimmed: "0.01". */
export function stroopsToXlmInput(value: string | bigint): string {
  const s = toStroops(value);
  const whole = (s / STROOPS_PER_XLM).toString();
  const frac = (s % STROOPS_PER_XLM).toString().padStart(DECIMALS, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : whole;
}
