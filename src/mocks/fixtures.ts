// Deterministic fixture generators with valid Stellar strkeys.
import { StrKey } from "@stellar/stellar-base";
import type { ApiKey, Deposit, LedgerEntry, TransactionDetail, TxStatus, TxTimelineEvent } from "@/lib/api/types";

export function seededRandom(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 2 ** 32;
    return s / 2 ** 32;
  };
}

function bytes(rand: () => number, n = 32): Uint8Array {
  return Uint8Array.from({ length: n }, () => Math.floor(rand() * 256));
}

// Random 32 bytes encode to a valid G… strkey; no keypair (or secret) is needed for mocks.
export const accountFrom = (rand: () => number) => StrKey.encodeEd25519PublicKey(Buffer.from(bytes(rand)));
export const contractFrom = (rand: () => number) => StrKey.encodeContract(Buffer.from(bytes(rand)));
export const hashFrom = (rand: () => number) => Array.from(bytes(rand), (b) => b.toString(16).padStart(2, "0")).join("");

const rand = seededRandom(7);
export const DEPOSIT_ADDRESS = accountFrom(rand);
/** Circle's testnet USDC issuer. */
export const USDC_ISSUER_TESTNET = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
export const END_USERS = Array.from({ length: 8 }, () => accountFrom(rand));
export const CONTRACTS = Array.from({ length: 3 }, () => contractFrom(rand));

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export function buildKeys(now: number): ApiKey[] {
  return [
    {
      id: "key_prod",
      label: "Production backend",
      prefix: "rly_live_Pq7Lm2Xa",
      status: "active",
      createdAt: new Date(now - 40 * DAY).toISOString(),
      createdBy: "Alex Owner",
      lastUsedAt: new Date(now - 5 * 60_000).toISOString(),
      expiresAt: null,
      revokedAt: null,
    },
    {
      id: "key_staging",
      label: "Staging",
      prefix: "rly_live_Zt4Vb8Qn",
      status: "active",
      createdAt: new Date(now - 12 * DAY).toISOString(),
      createdBy: "Sam Developer",
      lastUsedAt: new Date(now - 2 * DAY).toISOString(),
      expiresAt: null,
      revokedAt: null,
    },
    {
      id: "key_old",
      label: "Old laptop",
      prefix: "rly_live_Hd3Ws9Ke",
      status: "revoked",
      createdAt: new Date(now - 90 * DAY).toISOString(),
      createdBy: "Alex Owner",
      lastUsedAt: new Date(now - 60 * DAY).toISOString(),
      expiresAt: null,
      revokedAt: new Date(now - 55 * DAY).toISOString(),
    },
  ];
}

export function buildDepositsAndLedger(now: number, finalBalance: bigint): { deposits: Deposit[]; ledger: LedgerEntry[] } {
  const r = seededRandom(11);
  const deposits: Deposit[] = [];
  for (let i = 0; i < 14; i++) {
    const usdc = i % 3 === 1;
    const rate = "3.7215000"; // XLM per USDC, mock
    const amount = BigInt(Math.round((usdc ? 50 + r() * 200 : 200 + r() * 800) * 1e7));
    const credited = usdc ? (amount * 37215000n) / 10_000_000n : amount;
    deposits.push({
      id: `dep_${i}`,
      txHash: hashFrom(r),
      asset: usdc ? "USDC" : "XLM",
      amount: amount.toString(),
      creditedStroops: credited.toString(),
      rate: usdc ? rate : null,
      from: accountFrom(r),
      confirmedAt: new Date(now - (i * 6 + 1) * DAY - Math.floor(r() * 12) * HOUR).toISOString(),
    });
  }

  // Ledger: deposits and one operator adjustment, newest first, balances walk back from final.
  const entries: Omit<LedgerEntry, "balanceAfter">[] = deposits.map((d) => ({
    id: `led_${d.id}`,
    type: "deposit" as const,
    amount: d.creditedStroops,
    description: d.asset === "USDC" ? `USDC deposit converted at ${d.rate} XLM per USDC` : "XLM deposit",
    txHash: d.txHash,
    createdAt: d.confirmedAt,
  }));
  entries.push({
    id: "led_adj_1",
    type: "adjustment",
    amount: "500000000",
    description: "Goodwill credit after incident on 3 Nov",
    txHash: null,
    createdAt: new Date(now - 20 * DAY).toISOString(),
  });
  entries.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  // Spend between credits is not itemised here, so balanceAfter is illustrative.
  let balance = finalBalance;
  const ledger = entries.map((e) => {
    const entry = { ...e, balanceAfter: balance.toString() };
    balance = balance - BigInt(e.amount) + 1_500_000_000n;
    return entry;
  });
  return { deposits, ledger };
}

const STATUS_WEIGHTS: [TxStatus, number][] = [
  ["confirmed", 0.86],
  ["failed", 0.05],
  ["rejected", 0.05],
  ["submitted", 0.02],
  ["pending", 0.02],
];

function pickStatus(x: number): TxStatus {
  let acc = 0;
  for (const [s, w] of STATUS_WEIGHTS) {
    acc += w;
    if (x < acc) return s;
  }
  return "confirmed";
}

export function buildTransactions(now: number, count = 140): TransactionDetail[] {
  const r = seededRandom(23);
  return Array.from({ length: count }, (_, i) => {
    // Newest first; the first two are always in flight.
    const status = i === 0 ? "pending" : i === 1 ? "submitted" : pickStatus(r());
    const created = now - i * 37 * 60_000 - Math.floor(r() * 30) * 60_000;
    const soroban = r() < 0.7;
    const maxFee = soroban ? BigInt(200_000 + Math.floor(r() * 300_000)) : 10_000n;
    const charged = soroban ? (maxFee * BigInt(60 + Math.floor(r() * 35))) / 100n : 200n;
    const final = status === "confirmed" || status === "failed";
    const at = (offsetMs: number) => new Date(created + offsetMs).toISOString();

    const timeline: TxTimelineEvent[] = [{ status: "received", at: at(0), detail: null }];
    if (status === "rejected") {
      timeline.push({ status: "policy_rejected", at: at(40), detail: "Contract is not on the allow list." });
    } else {
      timeline.push({ status: "policy_passed", at: at(35), detail: null });
      if (status !== "pending") timeline.push({ status: "submitted", at: at(210), detail: null });
      if (status === "confirmed") timeline.push({ status: "confirmed", at: at(5400), detail: null });
      if (status === "failed") timeline.push({ status: "failed", at: at(5400), detail: "tx_failed: op_underfunded" });
    }

    return {
      id: `tx_${String(count - i).padStart(5, "0")}`,
      status,
      innerHash: hashFrom(r),
      feeBumpHash: status === "rejected" || status === "pending" ? null : hashFrom(r),
      endUser: END_USERS[Math.floor(r() * END_USERS.length)],
      contractId: soroban ? CONTRACTS[Math.floor(r() * CONTRACTS.length)] : null,
      operationType: soroban ? "invoke_host_function" : "payment",
      maxFee: maxFee.toString(),
      feeCharged: final ? charged.toString() : null,
      ledger: final ? 1_234_000 + count - i : null,
      resultCode: status === "failed" ? "tx_failed" : status === "confirmed" ? "tx_success" : null,
      createdAt: at(0),
      timeline,
    };
  });
}

export function buildPolicy(now: number): import("@/lib/api/types").Policy {
  return {
    version: 3,
    allowedOperations: ["invoke_host_function", "payment", "change_trust"],
    allowedContracts: [CONTRACTS[0], CONTRACTS[1]],
    maxFeePerTx: "1000000", // 0.1 XLM
    dailySpendCap: "1000000000", // 100 XLM
    perEndUser: { dailySpend: "10000000", dailyTransactions: 200 },
    rateLimits: { tenantPerMinute: 600, endUserPerMinute: 30 },
    updatedAt: new Date(now - 3 * DAY).toISOString(),
    updatedBy: "Alex Owner",
  };
}

export function buildDeliveries(now: number): import("@/lib/api/types").WebhookDelivery[] {
  const r = seededRandom(31);
  const events = ["transaction.confirmed", "transaction.failed", "budget.low", "deposit.confirmed"];
  return Array.from({ length: 36 }, (_, i) => {
    const created = new Date(now - i * 47 * 60_000).toISOString();
    const roll = r();
    const event = events[Math.floor(r() * events.length)];
    if (i === 2)
      return {
        id: `dlv_${i}`,
        event,
        status: "retrying" as const,
        responseCode: 503,
        attempt: 2,
        maxAttempts: 8,
        nextRetryAt: new Date(now + 4 * 60_000).toISOString(),
        durationMs: 412,
        error: null,
        createdAt: created,
      };
    if (i === 5)
      return {
        id: `dlv_${i}`,
        event,
        status: "failed" as const,
        responseCode: null,
        attempt: 8,
        maxAttempts: 8,
        nextRetryAt: null,
        durationMs: null,
        error: "Timed out after 10 seconds",
        createdAt: created,
      };
    const ok = roll < 0.9;
    return {
      id: `dlv_${i}`,
      event,
      status: ok ? ("succeeded" as const) : ("failed" as const),
      responseCode: ok ? 200 : 500,
      attempt: ok ? 1 : 8,
      maxAttempts: 8,
      nextRetryAt: null,
      durationMs: Math.round(80 + r() * 400),
      error: null,
      createdAt: created,
    };
  });
}

export function buildInvites(now: number): import("./db").MockInvite[] {
  return [
    {
      id: "inv_pending",
      tenantId: "ten_acme",
      token: "invpending0000000000000000000000",
      email: "riley@acme.test",
      role: "developer",
      invitedBy: "Alex Owner",
      createdAt: new Date(now - 2 * DAY).toISOString(),
      expiresAt: new Date(now + 5 * DAY).toISOString(),
    },
    {
      id: "inv_expired",
      tenantId: "ten_acme",
      token: "invexpired0000000000000000000000",
      email: "morgan@acme.test",
      role: "viewer",
      invitedBy: "Alex Owner",
      createdAt: new Date(now - 10 * DAY).toISOString(),
      expiresAt: new Date(now - 3 * DAY).toISOString(),
    },
  ];
}

export function buildActivity(now: number): import("@/lib/api/types").ActivityEvent[] {
  const alex = { name: "Alex Owner", email: "owner@acme.test" };
  const sam = { name: "Sam Developer", email: "dev@acme.test" };
  const rows: [number, import("@/lib/api/types").ActivityCategory, string, typeof alex | null, string | null, string | null][] = [
    [2 * DAY, "team", "member.invited", alex, "riley@acme.test", "developer"],
    [3 * DAY, "webhooks", "webhook.secret_revealed", sam, null, null],
    [4 * DAY, "budget", "deposit.confirmed", null, "500 XLM", null],
    [5 * DAY, "policy", "policy.updated", alex, "Version 3", null],
    [9 * DAY, "webhooks", "webhook.url_changed", sam, "https://api.acme-wallet.test/hooks/relay", null],
    [10 * DAY, "team", "member.invited", alex, "morgan@acme.test", "viewer"],
    [12 * DAY, "keys", "key.created", sam, "Staging", null],
    [20 * DAY, "keys", "key.revoked", alex, "Old laptop", null],
    [35 * DAY, "team", "invite.accepted", { name: "Vic Viewer", email: "viewer@acme.test" }, "viewer@acme.test", "viewer"],
    [40 * DAY, "keys", "key.created", alex, "Production backend", null],
    [41 * DAY, "security", "totp.enabled", sam, null, null],
    [60 * DAY, "settings", "settings.updated", alex, null, "Low balance alert"],
  ];
  return rows.map(([age, category, action, actor, target, detail], i) => ({
    id: `act_seed_${i}`,
    category,
    action,
    actor,
    target,
    detail,
    createdAt: new Date(now - age).toISOString(),
  }));
}

const sponsorRand = seededRandom(99);
export const SPONSOR_KEYS = Array.from({ length: 4 }, () => accountFrom(sponsorRand));

export function buildSponsors(now: number): import("@/lib/api/types").SponsorAccount[] {
  const xlm = (n: number) => (BigInt(Math.round(n * 100)) * 100_000n).toString();
  return [
    { id: "spn_1", label: "Sponsor 1", balance: xlm(18_420.5), inFlight: 3, txLast24h: 21_304, minutesAgo: 0, status: "active" as const, pausedReason: null },
    { id: "spn_2", label: "Sponsor 2", balance: xlm(16_980.25), inFlight: 2, txLast24h: 20_877, minutesAgo: 0, status: "active" as const, pausedReason: null },
    { id: "spn_3", label: "Sponsor 3", balance: xlm(612.75), inFlight: 1, txLast24h: 19_552, minutesAgo: 1, status: "active" as const, pausedReason: null },
    {
      id: "spn_4",
      label: "Sponsor 4",
      balance: xlm(9_870),
      inFlight: 0,
      txLast24h: 0,
      minutesAgo: 3 * 24 * 60,
      status: "paused" as const,
      pausedReason: "Sequence number drift after node upgrade; investigating.",
    },
  ].map(({ minutesAgo, ...s }, i) => ({
    ...s,
    publicKey: SPONSOR_KEYS[i],
    minBalance: xlm(1_000),
    lastUsedAt: new Date(now - minutesAgo * 60_000 - 4_000).toISOString(),
  }));
}

export function buildAudit(now: number): import("@/lib/api/types").AuditEvent[] {
  const jo = { name: "Jo Operator", email: "ops@relay.test" };
  const rows: [number, import("@/lib/api/types").AuditType, string, { id: string; name: string } | null, string | null, string][] = [
    [3 * DAY, "sponsor", "sponsor.paused", null, "Sponsor 4", "Sequence number drift after node upgrade; investigating."],
    [6 * DAY, "tenant", "tenant.suspended", { id: "ten_initech", name: "Initech Labs" }, null, "Unpaid invoice INV-2026-118. Reactivate once payment clears."],
    [15 * DAY, "budget", "budget.adjusted", { id: "ten_umbrella", name: "Umbrella Games" }, "+250 XLM", "Goodwill credit for the 2 Dec submission outage."],
    [30 * DAY, "budget", "budget.adjusted", { id: "ten_globex", name: "Globex Pay" }, "-120 XLM", "Reverse duplicate credit from ticket 4471."],
  ];
  return rows.map(([age, type, action, tenant, target, reason], i) => ({
    id: `aud_seed_${i}`,
    type,
    action,
    actor: jo,
    tenant,
    target,
    reason,
    createdAt: new Date(now - age).toISOString(),
  }));
}
