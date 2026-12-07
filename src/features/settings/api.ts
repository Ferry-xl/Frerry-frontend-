import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { budgetKeys } from "@/features/budget/api";
import { overviewKeys } from "@/features/overview/api";
import { api } from "@/lib/api/client";
import type { ActivityCategory, ActivityEvent, Page, TenantSettings, TenantSettingsUpdate } from "@/lib/api/types";

export const settingsKeys = {
  settings: ["tenant", "settings"] as const,
  activity: (category: ActivityCategory | null) => ["tenant", "activity", category] as const,
  allActivity: ["tenant", "activity"] as const,
};

export function useTenantSettings() {
  return useQuery({ queryKey: settingsKeys.settings, queryFn: ({ signal }) => api<TenantSettings>("/tenant/settings", { signal }) });
}

export function useSaveSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (update: TenantSettingsUpdate) => api<TenantSettings>("/tenant/settings", { method: "PATCH", body: update }),
    onSuccess: (s) => {
      qc.setQueryData(settingsKeys.settings, s);
      // The low balance threshold shows on the overview and budget pages.
      void qc.invalidateQueries({ queryKey: overviewKeys.summary });
      void qc.invalidateQueries({ queryKey: budgetKeys.budget, exact: true });
      void qc.invalidateQueries({ queryKey: settingsKeys.allActivity });
    },
  });
}

export function useActivity(category: ActivityCategory | null) {
  return useInfiniteQuery({
    queryKey: settingsKeys.activity(category),
    queryFn: ({ signal, pageParam }) =>
      api<Page<ActivityEvent>>("/tenant/activity", { signal, query: { category: category ?? undefined, cursor: pageParam ?? undefined } }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
}
