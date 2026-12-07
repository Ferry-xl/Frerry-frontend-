import { z } from "zod";
import type { TransactionFilters, TxStatus } from "@/lib/api/types";
import { isAccountAddress, isContractId, isTxHash } from "@/lib/stellar/validate";

export const TX_STATUSES: { value: TxStatus; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "submitted", label: "Submitted" },
  { value: "confirmed", label: "Confirmed" },
  { value: "failed", label: "Failed" },
  { value: "rejected", label: "Rejected by policy" },
];

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const optional = (check: (v: string) => boolean, message: string) =>
  z
    .string()
    .trim()
    .refine((v) => v === "" || check(v), message);

/** Form values: empty string means "no filter". */
export const filterFormSchema = z
  .object({
    status: z.enum(["", "pending", "submitted", "confirmed", "failed", "rejected"]),
    from: optional((v) => DATE.test(v), "Enter a valid date."),
    to: optional((v) => DATE.test(v), "Enter a valid date."),
    endUser: optional((v) => isAccountAddress(v.toUpperCase()), "Enter a valid Stellar account address (starts with G, 56 characters)."),
    contractId: optional((v) => isContractId(v.toUpperCase()), "Enter a valid contract ID (starts with C, 56 characters)."),
    hash: optional(isTxHash, "Enter a 64-character transaction hash."),
  })
  .refine((v) => !v.from || !v.to || v.from <= v.to, { path: ["to"], message: "The end date must be on or after the start date." });

export type FilterFormValues = z.infer<typeof filterFormSchema>;

export const EMPTY_FILTERS: FilterFormValues = { status: "", from: "", to: "", endUser: "", contractId: "", hash: "" };

/** Read filters from the URL, silently dropping anything invalid. */
export function filtersFromSearch(params: URLSearchParams): TransactionFilters {
  const raw = { ...EMPTY_FILTERS, ...Object.fromEntries([...params].filter(([k]) => k in EMPTY_FILTERS)) };
  const out: TransactionFilters = {};
  for (const key of Object.keys(EMPTY_FILTERS) as (keyof FilterFormValues)[]) {
    const single = filterFormSchema.safeParse({ ...EMPTY_FILTERS, [key]: raw[key] });
    if (single.success && single.data[key]) (out as Record<string, string>)[key] = normalise(key, single.data[key]);
  }
  if (out.from && out.to && out.from > out.to) delete out.to;
  return out;
}

function normalise(key: keyof FilterFormValues, value: string): string {
  if (key === "endUser" || key === "contractId") return value.toUpperCase();
  if (key === "hash") return value.toLowerCase();
  return value;
}

export function filtersToSearch(values: FilterFormValues): URLSearchParams {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(values)) if (v) params.set(k, normalise(k as keyof FilterFormValues, v));
  return params;
}

export function toFormValues(f: TransactionFilters): FilterFormValues {
  return { ...EMPTY_FILTERS, ...f };
}
