import { z } from "zod";
import { parseXlm } from "@/lib/stellar/format";

export const MIN_REASON = 10;
export const MAX_REASON = 500;
const MAX_ADJUSTMENT_STROOPS = 1_000_000n * 10_000_000n;

export const reasonSchema = z
  .string()
  .trim()
  .min(MIN_REASON, `Give a reason of at least ${MIN_REASON} characters, such as a ticket number and what happened.`)
  .max(MAX_REASON, `Use ${MAX_REASON} characters or fewer.`);

export const reasonFormSchema = z.object({ reason: reasonSchema });
export type ReasonValues = z.infer<typeof reasonFormSchema>;

export const adjustmentSchema = z.object({
  direction: z.enum(["credit", "debit"]),
  amount: z
    .string()
    .trim()
    .refine((v) => {
      const s = parseXlm(v);
      return s !== null && s > 0n && s <= MAX_ADJUSTMENT_STROOPS;
    }, "Enter an amount in XLM greater than 0 and up to 1,000,000, with up to 7 decimal places."),
  reason: reasonSchema,
});
export type AdjustmentValues = z.infer<typeof adjustmentSchema>;

/** Signed stroops for the API. Call only with values that passed adjustmentSchema. */
export function signedStroops(v: AdjustmentValues): bigint {
  const s = parseXlm(v.amount)!;
  return v.direction === "credit" ? s : -s;
}
