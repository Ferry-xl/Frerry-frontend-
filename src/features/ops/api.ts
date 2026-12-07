import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type {
  AuditEvent,
  AuditFilters,
  BudgetAdjustmentRequest,
  BudgetAdjustmentResult,
  LedgerEntry,
  OpsSummary,
  OpsTenant,
  OpsTenantDetail,
  OpsTenantFilters,
  Page,
  SponsorAccount,
} from "@/lib/api/types";

export const opsKeys = {
  all: ["ops"] as const,
  summary: ["ops", "summary"] as const,
  tenants: (f: OpsTenantFilters) => ["ops", "tenants", f] as const,
  tenant: (id: string) => ["ops", "tenant", id] as const,
  ledger: (id: string) => ["ops", "tenant", id, "ledger"] as const,
  sponsors: ["ops", "sponsors"] as const,
  audit: (f: AuditFilters) => ["ops", "audit", f] as const,
};

const enc = encodeURIComponent;

export function useOpsSummary() {
  return useQuery({ queryKey: opsKeys.summary, queryFn: ({ signal }) => api<OpsSummary>("/ops/summary", { signal }), refetchInterval: 60_000 });
}

export function useOpsTenants(filters: OpsTenantFilters) {
  return useInfiniteQuery({
    queryKey: opsKeys.tenants(filters),
    queryFn: ({ signal, pageParam }) => api<Page<OpsTenant>>("/ops/tenants", { signal, query: { ...filters, cursor: pageParam ?? undefined } }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    placeholderData: keepPreviousData,
  });
}

export function useOpsTenant(id: string) {
  return useQuery({ queryKey: opsKeys.tenant(id), queryFn: ({ signal }) => api<OpsTenantDetail>(`/ops/tenants/${enc(id)}`, { signal }) });
}

export function useOpsLedger(id: string) {
  return useInfiniteQuery({
    queryKey: opsKeys.ledger(id),
    queryFn: ({ signal, pageParam }) => api<Page<LedgerEntry>>(`/ops/tenants/${enc(id)}/ledger`, { signal, query: { cursor: pageParam ?? undefined } }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
}

/** Everything an operator action can change: invalidate the lot. Operator data is small and rarely cached long. */
function useInvalidateOps() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: opsKeys.all });
}

export function useAdjustBudget(tenantId: string) {
  const invalidate = useInvalidateOps();
  return useMutation({
    // The same key must be sent again if the request is retried, so the credit is applied once.
    mutationFn: ({ idempotencyKey, ...body }: BudgetAdjustmentRequest & { idempotencyKey: string }) =>
      api<BudgetAdjustmentResult>(`/ops/tenants/${enc(tenantId)}/adjustments`, { method: "POST", body, headers: { "Idempotency-Key": idempotencyKey } }),
    onSuccess: invalidate,
  });
}

export function useSetTenantStatus(tenantId: string) {
  const invalidate = useInvalidateOps();
  return useMutation({
    mutationFn: ({ action, reason }: { action: "suspend" | "reactivate"; reason: string }) =>
      api<OpsTenantDetail>(`/ops/tenants/${enc(tenantId)}/${action}`, { method: "POST", body: { reason } }),
    onSuccess: invalidate,
  });
}

export function useSponsors() {
  return useQuery({
    queryKey: opsKeys.sponsors,
    queryFn: ({ signal }) => api<{ items: SponsorAccount[] }>("/ops/sponsors", { signal }),
    select: (d) => d.items,
    refetchInterval: 30_000,
  });
}

export function useSetSponsorStatus() {
  const invalidate = useInvalidateOps();
  return useMutation({
    mutationFn: ({ id, action, reason }: { id: string; action: "pause" | "resume"; reason: string }) =>
      api<SponsorAccount>(`/ops/sponsors/${enc(id)}/${action}`, { method: "POST", body: { reason } }),
    onSuccess: invalidate,
  });
}

export function useAudit(filters: AuditFilters) {
  return useInfiniteQuery({
    queryKey: opsKeys.audit(filters),
    queryFn: ({ signal, pageParam }) => api<Page<AuditEvent>>("/ops/audit", { signal, query: { ...filters, cursor: pageParam ?? undefined } }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
}
