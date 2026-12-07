import { z } from "zod";
import type { TeamRole } from "@/lib/api/types";

export const ROLE_OPTIONS: { value: TeamRole; label: string; description: string }[] = [
  { value: "owner", label: "Owner", description: "Everything, including the team, policy and settings." },
  { value: "developer", label: "Developer", description: "Manage API keys and webhooks. View everything else." },
  { value: "viewer", label: "Viewer", description: "View only." },
];

export const roleLabel = (role: TeamRole) => ROLE_OPTIONS.find((o) => o.value === role)!.label;

export const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.")),
  role: z.enum(["owner", "developer", "viewer"], { error: "Choose a role." }),
});
export type InviteValues = z.infer<typeof inviteSchema>;

export const MIN_PASSWORD_LENGTH = 12;

export const acceptInviteSchema = z
  .object({
    name: z.string().trim().min(1, "Enter your name.").max(80, "Use 80 characters or fewer."),
    password: z.string().min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters.`).max(256, "Use 256 characters or fewer."),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "The passwords do not match." });
export type AcceptInviteValues = z.infer<typeof acceptInviteSchema>;
