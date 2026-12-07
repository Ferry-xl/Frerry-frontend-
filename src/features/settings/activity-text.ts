import type { ActivityCategory, ActivityEvent } from "@/lib/api/types";

export const CATEGORY_LABEL: Record<ActivityCategory, string> = {
  team: "Team",
  keys: "API keys",
  policy: "Policy",
  webhooks: "Webhooks",
  budget: "Budget",
  settings: "Settings",
  security: "Security",
};

const q = (t: string | null) => (t ? `“${t}”` : "");

const DESCRIBE: Record<string, (e: ActivityEvent) => string> = {
  "member.invited": (e) => `Invited ${e.target} as ${e.detail ?? "a member"}`,
  "invite.resent": (e) => `Resent the invitation to ${e.target}`,
  "invite.revoked": (e) => `Cancelled the invitation to ${e.target}`,
  "invite.accepted": (e) => `Joined the team as ${e.detail ?? "a member"}`,
  "member.role_changed": (e) => `Changed the role of ${e.target}${e.detail ? ` (${e.detail})` : ""}`,
  "member.removed": (e) => `Removed ${e.target} from the team`,
  "key.created": (e) => `Created API key ${q(e.target)}`,
  "key.renamed": (e) => `Renamed API key to ${q(e.target)}${e.detail ? ` (${e.detail})` : ""}`,
  "key.rotated": (e) => `Rotated API key ${q(e.target)}${e.detail ? ` (${e.detail})` : ""}`,
  "key.revoked": (e) => `Revoked API key ${q(e.target)}`,
  "policy.updated": (e) => `Updated the policy${e.target ? ` to ${e.target.toLowerCase()}` : ""}`,
  "webhook.url_changed": (e) => `Set the webhook URL to ${e.target}`,
  "webhook.url_removed": () => "Removed the webhook URL",
  "webhook.secret_revealed": () => "Revealed the webhook signing secret",
  "webhook.secret_rotated": () => "Rotated the webhook signing secret",
  "deposit.confirmed": (e) => `Confirmed a deposit${e.target ? ` of ${e.target}` : ""}`,
  "budget.adjusted": (e) => `Adjusted the budget by ${e.target}${e.detail ? `: ${e.detail}` : ""}`,
  "tenant.suspended": (e) => `Suspended this account${e.detail ? `: ${e.detail}` : ""}`,
  "tenant.reactivated": (e) => `Reactivated this account${e.detail ? `: ${e.detail}` : ""}`,
  "settings.updated": (e) => `Changed organisation settings${e.detail ? `: ${e.detail}` : ""}`,
  "totp.enabled": () => "Turned on two-factor authentication",
  "totp.disabled": () => "Turned off two-factor authentication",
};

/** Plain sentence for an event. Unknown actions fall back to the raw code so nothing is hidden. */
export function describeActivity(e: ActivityEvent): string {
  const fn = DESCRIBE[e.action];
  if (fn) return fn(e);
  return [e.action, e.target, e.detail].filter(Boolean).join(" · ");
}
