// Hand-written until the backend OpenAPI spec exists; replaced by generated types in phase (f).
// Amounts are integer stroop strings.

export type TeamRole = "owner" | "developer" | "viewer";
export type TenantStatus = "active" | "suspended";

export interface ApiErrorBody {
  code: string;
  message: string;
  fields?: Record<string, string>;
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  totpEnabled: boolean;
}

export interface Session {
  user: SessionUser;
  isOperator: boolean;
  /** Null for operator staff accounts. */
  tenant: { id: string; name: string; status: TenantStatus } | null;
  role: TeamRole | null;
}

export type LoginResponse = { status: "ok"; session: Session } | { status: "totp_required"; challengeId: string };

export interface CsrfResponse {
  token: string;
}

export interface TotpSetupResponse {
  secret: string;
  otpauthUrl: string;
}

export interface TenantSummary {
  balance: string;
  lowBalanceThreshold: string;
  spendToday: string;
  spendMonth: string;
  txCountMonth: number;
  /** 0..1 over the current month. */
  successRate: number;
}

export type SpendRange = "7d" | "30d" | "90d";

export interface SpendPoint {
  /** ISO date (UTC day bucket). */
  date: string;
  stroops: string;
  txCount: number;
}

export interface SpendSeries {
  range: SpendRange;
  points: SpendPoint[];
}

export interface PriceQuote {
  asset: "XLM";
  currency: string;
  /** Decimal string, fiat per 1 XLM. */
  price: string;
  asOf: string;
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

// API keys

export type ApiKeyStatus = "active" | "expiring" | "revoked";

export interface ApiKey {
  id: string;
  label: string;
  /** Non-secret leading part, e.g. "rly_live_Ab12Cd34". */
  prefix: string;
  status: ApiKeyStatus;
  createdAt: string;
  createdBy: string;
  lastUsedAt: string | null;
  /** Set while a rotated key is in its grace period. */
  expiresAt: string | null;
  revokedAt: string | null;
}

/** The only response that ever contains the full key. */
export interface ApiKeyWithSecret {
  key: ApiKey;
  secret: string;
}

export interface RotateKeyResponse extends ApiKeyWithSecret {
  previous: ApiKey;
}

// Budget

export type DepositAsset = "XLM" | "USDC";

export interface DepositInstructions {
  address: string;
  memoType: "id";
  memo: string;
  assets: { code: DepositAsset; issuer: string | null }[];
  /** How non-XLM deposits are credited. Shown verbatim. */
  conversionNote: string;
  minimumDeposit: string;
}

export interface Deposit {
  id: string;
  txHash: string;
  asset: DepositAsset;
  /** Amount received, in the asset's 7-dp base units. */
  amount: string;
  /** XLM credited to the budget, in stroops. */
  creditedStroops: string;
  /** XLM per unit of asset used for conversion; null for XLM. */
  rate: string | null;
  from: string;
  confirmedAt: string;
}

export type LedgerEntryType = "deposit" | "adjustment";

export interface LedgerEntry {
  id: string;
  type: LedgerEntryType;
  /** Signed stroops. */
  amount: string;
  balanceAfter: string;
  description: string;
  txHash: string | null;
  createdAt: string;
}

export interface Budget {
  balance: string;
  lowBalanceThreshold: string;
}

// Transactions

export type TxStatus = "pending" | "submitted" | "confirmed" | "failed" | "rejected";

export interface Transaction {
  id: string;
  status: TxStatus;
  innerHash: string;
  /** Null when Relay never built a fee bump (e.g. rejected by policy). */
  feeBumpHash: string | null;
  endUser: string;
  contractId: string | null;
  operationType: string;
  /** Max fee Relay offered, stroops. */
  maxFee: string;
  /** Actual fee charged on-chain, stroops; null until final. */
  feeCharged: string | null;
  ledger: number | null;
  resultCode: string | null;
  createdAt: string;
}

export interface TxTimelineEvent {
  status: "received" | "policy_passed" | "policy_rejected" | "submitted" | "confirmed" | "failed";
  at: string;
  detail: string | null;
}

export interface TransactionDetail extends Transaction {
  timeline: TxTimelineEvent[];
}

export interface TransactionFilters {
  status?: TxStatus;
  from?: string;
  to?: string;
  endUser?: string;
  contractId?: string;
  /** Inner or fee bump hash. */
  hash?: string;
}

// Policy

export type OperationType =
  | "invoke_host_function"
  | "extend_footprint_ttl"
  | "restore_footprint"
  | "payment"
  | "path_payment_strict_send"
  | "path_payment_strict_receive"
  | "create_account"
  | "change_trust"
  | "manage_sell_offer"
  | "manage_buy_offer"
  | "set_options"
  | "manage_data"
  | "create_claimable_balance"
  | "claim_claimable_balance";

export interface Policy {
  /** Optimistic concurrency token; send back unchanged on update. */
  version: number;
  allowedOperations: OperationType[];
  /** Only applies to invoke_host_function. Empty means no contract is allowed. */
  allowedContracts: string[];
  /** Stroops. */
  maxFeePerTx: string;
  /** Stroops; null means no cap. */
  dailySpendCap: string | null;
  perEndUser: {
    /** Stroops per UTC day; null means no limit. */
    dailySpend: string | null;
    dailyTransactions: number | null;
  };
  rateLimits: {
    tenantPerMinute: number;
    endUserPerMinute: number | null;
  };
  updatedAt: string;
  updatedBy: string;
}

export type PolicyUpdate = Omit<Policy, "updatedAt" | "updatedBy">;

// Webhooks

export interface WebhookConfig {
  url: string | null;
  /** Non-secret leading part of the signing secret. */
  secretPrefix: string;
  updatedAt: string | null;
}

export type DeliveryStatus = "succeeded" | "retrying" | "failed" | "pending";

export interface WebhookDelivery {
  id: string;
  event: string;
  status: DeliveryStatus;
  /** HTTP status from the last attempt; null if no response (timeout, DNS, TLS). */
  responseCode: number | null;
  attempt: number;
  maxAttempts: number;
  nextRetryAt: string | null;
  durationMs: number | null;
  error: string | null;
  createdAt: string;
}

// Team

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: TeamRole;
  totpEnabled: boolean;
  joinedAt: string;
  lastActiveAt: string | null;
}

export interface Invite {
  id: string;
  email: string;
  role: TeamRole;
  invitedBy: string;
  createdAt: string;
  expiresAt: string;
}

/** Returned only when an invite is created or resent. The link is a bearer secret. */
export interface InviteWithLink {
  invite: Invite;
  /** Path on this dashboard, e.g. "/invite/abc…". */
  acceptPath: string;
}

/** Public view of an invite, shown to the person accepting it. */
export interface InvitePreview {
  tenantName: string;
  email: string;
  role: TeamRole;
  invitedBy: string;
  expiresAt: string;
}

// Tenant settings

export interface NotificationSettings {
  lowBalanceEmail: boolean;
  failedWebhookEmail: boolean;
  weeklySummaryEmail: boolean;
}

export interface TenantSettings {
  name: string;
  /** Stroops. */
  lowBalanceThreshold: string;
  notifications: NotificationSettings;
  updatedAt: string;
}

export type TenantSettingsUpdate = Partial<Pick<TenantSettings, "name" | "lowBalanceThreshold" | "notifications">>;

// Activity

export type ActivityCategory = "team" | "keys" | "policy" | "webhooks" | "budget" | "settings" | "security";

export interface ActivityEvent {
  id: string;
  category: ActivityCategory;
  /** Dotted code, e.g. "key.created". Unknown codes are shown as-is. */
  action: string;
  /** Null for actions Relay took itself, such as confirming a deposit. */
  actor: { name: string; email: string } | null;
  /** What the action applied to, e.g. a key label or an email address. */
  target: string | null;
  /** Extra context, e.g. "developer → viewer". */
  detail: string | null;
  createdAt: string;
}

// Operator console

export interface OpsTenant {
  id: string;
  name: string;
  status: TenantStatus;
  /** Stroops. */
  balance: string;
  lowBalanceThreshold: string;
  txCountMonth: number;
  successRate: number;
  memberCount: number;
  createdAt: string;
  /** Set while suspended. */
  suspendedReason: string | null;
}

export interface OpsTenantDetail extends OpsTenant {
  /** Stroops spent this calendar month (UTC). */
  spendMonth: string;
  depositMemo: string;
  members: TeamMember[];
}

export interface OpsTenantFilters {
  /** Matches name or id. */
  q?: string;
  status?: TenantStatus;
}

export interface BudgetAdjustmentRequest {
  /** Signed stroops: positive credits the budget, negative debits it. */
  amount: string;
  /** Shown to the tenant in their budget history and kept in the audit log. */
  reason: string;
}

export interface BudgetAdjustmentResult {
  entry: LedgerEntry;
  /** Stroops after the adjustment. */
  balance: string;
}

export type SponsorStatus = "active" | "paused";

/** One of Relay's own fee-paying Stellar accounts. Secret keys never leave the backend's key store. */
export interface SponsorAccount {
  id: string;
  label: string;
  publicKey: string;
  status: SponsorStatus;
  /** Stroops. */
  balance: string;
  /** Alert below this many stroops. */
  minBalance: string;
  /** Fee bumps submitted but not yet final. */
  inFlight: number;
  txLast24h: number;
  lastUsedAt: string | null;
  pausedReason: string | null;
}

export interface OpsSummary {
  tenants: { active: number; suspended: number };
  /** Active tenants whose budget is under their own alert amount. */
  lowBudgetTenants: { id: string; name: string; balance: string; lowBalanceThreshold: string }[];
  sponsors: { active: number; paused: number; totalBalance: string };
  lowSponsors: { id: string; label: string; balance: string; minBalance: string }[];
  txLast24h: number;
}

export type AuditType = "budget" | "tenant" | "sponsor";

export interface AuditEvent {
  id: string;
  type: AuditType;
  /** Dotted code, e.g. "budget.adjusted". */
  action: string;
  actor: { name: string; email: string };
  tenant: { id: string; name: string } | null;
  /** What the action applied to, e.g. a sponsor account label or a signed amount. */
  target: string | null;
  reason: string;
  createdAt: string;
}

export interface AuditFilters {
  type?: AuditType;
  tenantId?: string;
}
