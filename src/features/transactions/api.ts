import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { Page, Transaction, TransactionDetail, TransactionFilters } from "@/lib/api/types";

export const txKeys = {
  list: (f: TransactionFilters) => ["transactions", "list", f] as const,
  detail: (id: string) => ["transactions", "detail", id] as const,
};

export function useTransactions(filters: TransactionFilters) {
  return useInfiniteQuery({
    queryKey: txKeys.list(filters),
    queryFn: ({ signal, pageParam }) => api<Page<Transaction>>("/transactions", { signal, query: { ...filters, cursor: pageParam ?? undefined } }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
}

export function useTransaction(id: string) {
  return useQuery({
    queryKey: txKeys.detail(id),
    queryFn: ({ signal }) => api<TransactionDetail>(`/transactions/${encodeURIComponent(id)}`, { signal }),
    // Keep polling until the transaction is final.
    refetchInterval: (q) => (q.state.data && ["pending", "submitted"].includes(q.state.data.status) ? 5_000 : false),
  });
}
