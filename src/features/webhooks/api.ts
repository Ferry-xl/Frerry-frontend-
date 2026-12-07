import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { DeliveryStatus, Page, WebhookConfig, WebhookDelivery } from "@/lib/api/types";

export const webhookKeys = {
  config: ["webhook"] as const,
  deliveries: (status: DeliveryStatus | null) => ["webhook", "deliveries", status] as const,
  allDeliveries: ["webhook", "deliveries"] as const,
};

export function useWebhook() {
  return useQuery({ queryKey: webhookKeys.config, queryFn: ({ signal }) => api<WebhookConfig>("/webhook", { signal }) });
}

export function useSaveWebhookUrl() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (url: string | null) => api<WebhookConfig>("/webhook", { method: "PUT", body: { url } }),
    onSuccess: (cfg) => qc.setQueryData(webhookKeys.config, cfg),
  });
}

/** Secrets are returned to the caller only, never written to the query cache. */
export function useRevealSecret() {
  return useMutation({ mutationFn: () => api<{ secret: string }>("/webhook/secret/reveal", { method: "POST" }) });
}

export function useRotateSecret() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ secret: string }>("/webhook/secret/rotate", { method: "POST" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: webhookKeys.config, exact: true }),
  });
}

export function useSendTestEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<WebhookDelivery>("/webhook/test", { method: "POST" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: webhookKeys.allDeliveries }),
  });
}

export function useRetryDelivery() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<WebhookDelivery>(`/webhook/deliveries/${encodeURIComponent(id)}/retry`, { method: "POST" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: webhookKeys.allDeliveries }),
  });
}

export function useDeliveries(status: DeliveryStatus | null) {
  return useInfiniteQuery({
    queryKey: webhookKeys.deliveries(status),
    queryFn: ({ signal, pageParam }) =>
      api<Page<WebhookDelivery>>("/webhook/deliveries", { signal, query: { status: status ?? undefined, cursor: pageParam ?? undefined } }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    refetchInterval: 15_000,
  });
}
