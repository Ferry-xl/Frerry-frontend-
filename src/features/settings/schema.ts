import { z } from "zod";
import type { TenantSettings, TenantSettingsUpdate } from "@/lib/api/types";
import { parseXlm, stroopsToXlmInput } from "@/lib/stellar/format";

export const settingsFormSchema = z.object({
  name: z.string().trim().min(1, "Enter a name.").max(64, "Use 64 characters or fewer."),
  lowBalanceThreshold: z
    .string()
    .trim()
    .refine((v) => parseXlm(v) !== null, "Enter an amount in XLM, with up to 7 decimal places. Use 0 to turn the alert off."),
  lowBalanceEmail: z.boolean(),
  failedWebhookEmail: z.boolean(),
  weeklySummaryEmail: z.boolean(),
});
export type SettingsFormValues = z.infer<typeof settingsFormSchema>;

export function toSettingsForm(s: TenantSettings): SettingsFormValues {
  return {
    name: s.name,
    lowBalanceThreshold: stroopsToXlmInput(s.lowBalanceThreshold),
    ...s.notifications,
  };
}

/** Call only with values that passed settingsFormSchema. */
export function toSettingsUpdate(v: SettingsFormValues): TenantSettingsUpdate {
  return {
    name: v.name.trim(),
    lowBalanceThreshold: parseXlm(v.lowBalanceThreshold)!.toString(),
    notifications: { lowBalanceEmail: v.lowBalanceEmail, failedWebhookEmail: v.failedWebhookEmail, weeklySummaryEmail: v.weeklySummaryEmail },
  };
}
