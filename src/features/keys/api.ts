import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { ApiKey, ApiKeyWithSecret, RotateKeyResponse } from "@/lib/api/types";

export const keyKeys = { all: ["keys"] as const };

export function useApiKeys() {
  return useQuery({
    queryKey: keyKeys.all,
    queryFn: ({ signal }) => api<{ items: ApiKey[] }>("/keys", { signal }),
    select: (d) => d.items,
  });
}

/** Secrets returned here must not be cached: callers move them to local state and reset the mutation. */
export function useCreateKey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (label: string) => api<ApiKeyWithSecret>("/keys", { method: "POST", body: { label } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keyKeys.all }),
  });
}

export function useRenameKey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, label }: { id: string; label: string }) => api<ApiKey>(`/keys/${encodeURIComponent(id)}`, { method: "PATCH", body: { label } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keyKeys.all }),
  });
}

export function useRevokeKey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<ApiKey>(`/keys/${encodeURIComponent(id)}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keyKeys.all }),
  });
}

export function useRotateKey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, graceSeconds }: { id: string; graceSeconds: number }) =>
      api<RotateKeyResponse>(`/keys/${encodeURIComponent(id)}/rotate`, { method: "POST", body: { graceSeconds } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keyKeys.all }),
  });
}
