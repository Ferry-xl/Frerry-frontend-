import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { PriceQuote, SpendRange, SpendSeries, TenantSummary } from "@/lib/api/types";

export const FIAT_CURRENCY = process.env.NEXT_PUBLIC_FIAT_CURRENCY ?? "GBP";

export const overviewKeys = {
  summary: ["tenant", "summary"] as const,
  spend: (range: SpendRange) => ["tenant", "spend", range] as const,
  price: (currency: string) => ["prices", "xlm", currency] as const,
};

export function useTenantSummary() {
  return useQuery({
    queryKey: overviewKeys.summary,
    queryFn: ({ signal }) => api<TenantSummary>("/tenant/summary", { signal }),
    refetchInterval: 60_000,
  });
}

export function useSpendSeries(range: SpendRange) {
  return useQuery({
    queryKey: overviewKeys.spend(range),
    queryFn: ({ signal }) => api<SpendSeries>("/tenant/spend", { query: { range }, signal }),
    placeholderData: (prev) => prev,
  });
}

/** Fiat price for estimates only. Failure is non-fatal: estimates are hidden. */
export function useXlmPrice(currency = FIAT_CURRENCY) {
  return useQuery({
    queryKey: overviewKeys.price(currency),
    queryFn: ({ signal }) => api<PriceQuote>("/prices/xlm", { query: { currency }, signal }),
    staleTime: 5 * 60_000,
    retry: false,
  });
}
