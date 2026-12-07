import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { Invite, InvitePreview, InviteWithLink, LoginResponse, TeamMember, TeamRole } from "@/lib/api/types";

export const teamKeys = {
  members: ["team", "members"] as const,
  invites: ["team", "invites"] as const,
  preview: (token: string) => ["invite", token] as const,
};

export function useMembers() {
  return useQuery({
    queryKey: teamKeys.members,
    queryFn: ({ signal }) => api<{ items: TeamMember[] }>("/team/members", { signal }),
    select: (d) => d.items,
  });
}

/** Owners only; the backend returns 403 for other roles. */
export function useInvites(enabled: boolean) {
  return useQuery({
    queryKey: teamKeys.invites,
    queryFn: ({ signal }) => api<{ items: Invite[] }>("/team/invites", { signal }),
    select: (d) => d.items,
    enabled,
  });
}

export function useChangeRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, role }: { id: string; role: TeamRole }) =>
      api<TeamMember>(`/team/members/${encodeURIComponent(id)}`, { method: "PATCH", body: { role } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: teamKeys.members }),
  });
}

export function useRemoveMember() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/team/members/${encodeURIComponent(id)}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: teamKeys.members }),
  });
}

/** The accept link is a bearer secret: callers keep it in local state and reset the mutation. */
export function useCreateInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { email: string; role: TeamRole }) => api<InviteWithLink>("/team/invites", { method: "POST", body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: teamKeys.invites }),
  });
}

export function useResendInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<InviteWithLink>(`/team/invites/${encodeURIComponent(id)}/resend`, { method: "POST" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: teamKeys.invites }),
  });
}

export function useRevokeInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/team/invites/${encodeURIComponent(id)}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: teamKeys.invites }),
  });
}

export function useInvitePreview(token: string) {
  return useQuery({
    queryKey: teamKeys.preview(token),
    queryFn: ({ signal }) => api<InvitePreview>(`/invites/${encodeURIComponent(token)}`, { signal }),
    retry: false,
  });
}

export function useAcceptInvite(token: string) {
  return useMutation({
    mutationFn: (body: { name: string; password: string }) => api<LoginResponse>(`/invites/${encodeURIComponent(token)}/accept`, { method: "POST", body }),
  });
}
