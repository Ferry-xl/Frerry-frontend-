import type { OperationType } from "@/lib/api/types";

export interface OperationOption {
  value: OperationType;
  label: string;
}

/** Soroban operations. A Soroban transaction holds exactly one of these and no classic operations. */
export const SOROBAN_OPERATIONS: OperationOption[] = [
  { value: "invoke_host_function", label: "Invoke contract (invoke_host_function)" },
  { value: "extend_footprint_ttl", label: "Extend contract data TTL (extend_footprint_ttl)" },
  { value: "restore_footprint", label: "Restore archived contract data (restore_footprint)" },
];

export const CLASSIC_OPERATIONS: OperationOption[] = [
  { value: "payment", label: "Payment" },
  { value: "path_payment_strict_send", label: "Path payment (strict send)" },
  { value: "path_payment_strict_receive", label: "Path payment (strict receive)" },
  { value: "create_account", label: "Create account" },
  { value: "change_trust", label: "Change trustline" },
  { value: "manage_sell_offer", label: "Manage sell offer" },
  { value: "manage_buy_offer", label: "Manage buy offer" },
  { value: "set_options", label: "Set account options" },
  { value: "manage_data", label: "Manage data entry" },
  { value: "create_claimable_balance", label: "Create claimable balance" },
  { value: "claim_claimable_balance", label: "Claim claimable balance" },
];

export const ALL_OPERATIONS = [...SOROBAN_OPERATIONS, ...CLASSIC_OPERATIONS];

export const operationLabel = (op: OperationType) => ALL_OPERATIONS.find((o) => o.value === op)?.label ?? op;

/**
 * Smallest valid fee for a fee bump wrapping a one-operation transaction:
 * the network minimum base fee (100 stroops) times (inner operations + 1).
 */
export const MIN_FEE_BUMP_STROOPS = 200n;
