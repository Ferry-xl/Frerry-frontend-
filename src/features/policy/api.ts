import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { Policy, PolicyUpdate } from "@/lib/api/types";

export const policyKeys = { policy: ["policy"] as const };

export function usePolicy() {
  return useQuery({
    queryKey: policyKeys.policy,
    queryFn: ({ signal }) => api<Policy>("/policy", { signal }),
    // Never refetch under an open form; conflicts are caught by version on save.
    refetchOnWindowFocus: false,
  });
}

export function useSavePolicy() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (update: PolicyUpdate) => api<Policy>("/policy", { method: "PUT", body: update }),
    onSuccess: (saved) => qc.setQueryData(policyKeys.policy, saved),
  });
}
