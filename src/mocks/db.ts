// In-memory mock backend state. Reset between tests with resetDb().
import type {
  ActivityEvent,
  ApiKey,
  Invite,
  Deposit,
  LedgerEntry,
  NotificationSettings,
  Policy,
  SpendPoint,
  TeamRole,
  TenantStatus,
  TransactionDetail,
  WebhookConfig,
  WebhookDelivery,
} from "@/lib/api/types";
import {
  buildActivity,
  buildAudit,
  buildDeliveries,
  buildDepositsAndLedger,
  buildInvites,
  buildKeys,
  buildPolicy,
  buildSponsors,
  buildTransactions,
  seededRandom,
} from "./fixtures";

export interface MockUser {
  id: string;
  email: string;
  name: string;
  password: string;
  totpEnabled: boolean;
  /** Secret issued by setup but not yet confirmed. */
  pendingTotpSecret: string | null;
  isOperator: boolean;
  tenantId: string | null;
  role: TeamRole | null;
  joinedAt: string;
  lastActiveAt: string | null;
}

export interface MockInvite extends Invite {
  tenantId: string;
  /** Bearer token in the accept link. */
  token: string;
}

export interface MockTenant {
  id: string;
  name: string;
  status: TenantStatus;
  balance: bigint;
  lowBalanceThreshold: bigint;
  txCountMonth: number;
  successRate: number;
  /** Daily spend, oldest first, last entry is today. */
  dailySpend: SpendPoint[];
  depositMemo: string;
  keys: ApiKey[];
  deposits: Deposit[];
  ledger: LedgerEntry[];
  transactions: TransactionDetail[];
  policy: Policy;
  webhook: WebhookConfig;
  webhookSecret: string;
  deliveries: WebhookDelivery[];
  notifications: NotificationSettings;
  settingsUpdatedAt: string;
  /** Newest first. */
  activity: ActivityEvent[];
  createdAt: string;
  suspendedReason: string | null;
}

/** The only TOTP code accepted in mocks. */
export const MOCK_TOTP_CODE = "123456";
export const MOCK_PASSWORD = "correct-horse-battery";

function buildDailySpend(days: number, seed: number, baseXlm: number): SpendPoint[] {
  const rand = seededRandom(seed);
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(today);
    d.setUTCDate(today.getUTCDate() - (days - 1 - i));
    const txCount = Math.round(400 + rand() * 600);
    const xlm = baseXlm * (0.6 + rand() * 0.8);
    return {
      date: d.toISOString().slice(0, 10),
      stroops: BigInt(Math.round(xlm * 1e7)).toString(),
      txCount,
    };
  });
}

const DAY = 86_400_000;

function initialState() {
  const now = Date.now();
  const ago = (ms: number) => new Date(now - ms).toISOString();
  const users: MockUser[] = [
    {
      id: "usr_owner",
      email: "owner@acme.test",
      name: "Alex Owner",
      password: MOCK_PASSWORD,
      totpEnabled: false,
      pendingTotpSecret: null,
      isOperator: false,
      tenantId: "ten_acme",
      role: "owner",
      joinedAt: ago(400 * DAY),
      lastActiveAt: ago(5 * 60_000),
    },
    {
      id: "usr_dev",
      email: "dev@acme.test",
      name: "Sam Developer",
      password: MOCK_PASSWORD,
      totpEnabled: true,
      pendingTotpSecret: null,
      isOperator: false,
      tenantId: "ten_acme",
      role: "developer",
      joinedAt: ago(210 * DAY),
      lastActiveAt: ago(3 * 3_600_000),
    },
    {
      id: "usr_viewer",
      email: "viewer@acme.test",
      name: "Vic Viewer",
      password: MOCK_PASSWORD,
      totpEnabled: false,
      pendingTotpSecret: null,
      isOperator: false,
      tenantId: "ten_acme",
      role: "viewer",
      joinedAt: ago(35 * DAY),
      lastActiveAt: ago(6 * DAY),
    },
    {
      id: "usr_ops",
      email: "ops@relay.test",
      name: "Jo Operator",
      password: MOCK_PASSWORD,
      totpEnabled: false,
      pendingTotpSecret: null,
      isOperator: true,
      tenantId: null,
      role: null,
      joinedAt: ago(500 * DAY),
      lastActiveAt: null,
    },
  ];

  const balance = 1_234_5000000n;
  const { deposits, ledger } = buildDepositsAndLedger(now, balance);
  const tenants: MockTenant[] = [
    {
      id: "ten_acme",
      name: "Acme Wallet",
      status: "active",
      // Below threshold so the low budget warning shows in the demo.
      balance,
      lowBalanceThreshold: 2_000_0000000n,
      txCountMonth: 18_342,
      successRate: 0.9734,
      dailySpend: buildDailySpend(90, 42, 3.2),
      depositMemo: "4815162342",
      keys: buildKeys(now),
      deposits,
      ledger,
      transactions: buildTransactions(now),
      policy: buildPolicy(now),
      webhook: { url: "https://api.acme-wallet.test/hooks/relay", secretPrefix: "whsec_9fK2", updatedAt: new Date(now - 9 * 86_400_000).toISOString() },
      webhookSecret: "whsec_9fK2mQ7xL4pR8vN1bT6yH3cJ5wZ0aE2s",
      deliveries: buildDeliveries(now),
      notifications: { lowBalanceEmail: true, failedWebhookEmail: true, weeklySummaryEmail: false },
      settingsUpdatedAt: ago(30 * DAY),
      activity: buildActivity(now),
      createdAt: ago(400 * DAY),
      suspendedReason: null,
    },
    otherTenant(now, {
      id: "ten_globex",
      name: "Globex Pay",
      seed: 11,
      balanceXlm: 48_210,
      thresholdXlm: 5_000,
      txCountMonth: 64_120,
      successRate: 0.9912,
      ageDays: 260,
    }),
    otherTenant(now, {
      id: "ten_umbrella",
      name: "Umbrella Games",
      seed: 23,
      balanceXlm: 312,
      thresholdXlm: 1_000,
      txCountMonth: 9_877,
      successRate: 0.9541,
      ageDays: 120,
    }),
    {
      ...otherTenant(now, {
        id: "ten_initech",
        name: "Initech Labs",
        seed: 37,
        balanceXlm: 2_500,
        thresholdXlm: 500,
        txCountMonth: 0,
        successRate: 0,
        ageDays: 75,
      }),
      status: "suspended",
      suspendedReason: "Unpaid invoice INV-2026-118. Reactivate once payment clears.",
    },
  ];
  users.push(
    otherOwner("usr_globex", "kim@globex.test", "Kim Globex", "ten_globex", now - 260 * DAY),
    otherOwner("usr_umbrella", "pat@umbrella.test", "Pat Umbrella", "ten_umbrella", now - 120 * DAY),
    otherOwner("usr_initech", "lee@initech.test", "Lee Initech", "ten_initech", now - 75 * DAY),
  );

  return {
    users,
    tenants,
    invites: buildInvites(now),
    sponsors: buildSponsors(now),
    /** Operator actions, newest first. */
    audit: buildAudit(now),
    /** Idempotency-Key -> stored response, so a retried adjustment is applied once. */
    idempotency: new Map<string, { status: number; body: unknown; request: string }>(),
    /** session token -> user id */
    sessions: new Map<string, string>(),
    /** TOTP challenge id -> user id */
    challenges: new Map<string, string>(),
    /** Used when unit tests run without cookies. */
    testSessionUserId: null as string | null,
    priceGbpPerXlm: "0.2143",
  };
}

function otherOwner(id: string, email: string, name: string, tenantId: string, joined: number): MockUser {
  return {
    id,
    email,
    name,
    password: MOCK_PASSWORD,
    totpEnabled: false,
    pendingTotpSecret: null,
    isOperator: false,
    tenantId,
    role: "owner",
    joinedAt: new Date(joined).toISOString(),
    lastActiveAt: new Date(joined + 30 * DAY).toISOString(),
  };
}

/** Smaller tenants for the operator console. */
function otherTenant(
  now: number,
  o: { id: string; name: string; seed: number; balanceXlm: number; thresholdXlm: number; txCountMonth: number; successRate: number; ageDays: number },
): MockTenant {
  const balance = BigInt(o.balanceXlm) * 10_000_000n;
  const { deposits, ledger } = buildDepositsAndLedger(now, balance);
  return {
    id: o.id,
    name: o.name,
    status: "active",
    balance,
    lowBalanceThreshold: BigInt(o.thresholdXlm) * 10_000_000n,
    txCountMonth: o.txCountMonth,
    successRate: o.successRate,
    dailySpend: buildDailySpend(90, o.seed, o.txCountMonth / 3000),
    depositMemo: String(1_000_000_000 + o.seed * 7919),
    keys: [],
    deposits,
    ledger,
    transactions: [],
    policy: buildPolicy(now),
    webhook: { url: null, secretPrefix: "whsec_0000", updatedAt: null },
    webhookSecret: `whsec_0000${o.id}`,
    deliveries: [],
    notifications: { lowBalanceEmail: true, failedWebhookEmail: true, weeklySummaryEmail: false },
    settingsUpdatedAt: new Date(now - o.ageDays * DAY).toISOString(),
    activity: [],
    createdAt: new Date(now - o.ageDays * DAY).toISOString(),
    suspendedReason: null,
  };
}

export let db = initialState();

export function resetDb() {
  db = initialState();
}

export function randomToken(bytes = 24): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
}
