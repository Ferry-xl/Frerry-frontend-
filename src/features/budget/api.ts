import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { Budget, Deposit, DepositInstructions, LedgerEntry, Page } from "@/lib/api/types";

export const budgetKeys = {
  budget: ["budget"] as const,
  instructions: ["budget", "instructions"] as const,
  deposits: ["budget", "deposits"] as const,
  ledger: ["budget", "ledger"] as const,
};

export function useBudget() {
  return useQuery({ queryKey: budgetKeys.budget, queryFn: ({ signal }) => api<Budget>("/budget", { signal }) });
}

export function useDepositInstructions() {
  return useQuery({
    queryKey: budgetKeys.instructions,
    queryFn: ({ signal }) => api<DepositInstructions>("/budget/deposit-instructions", { signal }),
    staleTime: Infinity,
  });
}

export function useDeposits() {
  return useInfiniteQuery({
    queryKey: budgetKeys.deposits,
    queryFn: ({ signal, pageParam }) => api<Page<Deposit>>("/budget/deposits", { signal, query: { cursor: pageParam ?? undefined } }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    // Poll so new deposits appear while the top-up screen is open.
    refetchInterval: 30_000,
  });
}

export function useLedger() {
  return useInfiniteQuery({
    queryKey: budgetKeys.ledger,
    queryFn: ({ signal, pageParam }) => api<Page<LedgerEntry>>("/budget/ledger", { signal, query: { cursor: pageParam ?? undefined } }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
}
