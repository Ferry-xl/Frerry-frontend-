import { http, HttpResponse } from "msw";
import type { PriceQuote, SpendRange, SpendSeries, TenantSummary } from "@/lib/api/types";
import { db } from "../db";
import { error, guard, type MockOptions } from "../http";

const RANGE_DAYS: Record<SpendRange, number> = { "7d": 7, "30d": 30, "90d": 90 };

export function tenantHandlers(opts: MockOptions) {
  const b = opts.base;
  return [
    http.get(`${b}/tenant/summary`, ({ request }) => {
      const g = guard(request, opts, "tenant");
      if ("response" in g) return g.response;
      const t = db.tenants.find((x) => x.id === g.user.tenantId)!;
      const month = new Date().toISOString().slice(0, 7);
      const spendMonth = t.dailySpend.filter((p) => p.date.startsWith(month)).reduce((sum, p) => sum + BigInt(p.stroops), 0n);
      return HttpResponse.json<TenantSummary>({
        balance: t.balance.toString(),
        lowBalanceThreshold: t.lowBalanceThreshold.toString(),
        spendToday: t.dailySpend.at(-1)?.stroops ?? "0",
        spendMonth: spendMonth.toString(),
        txCountMonth: t.txCountMonth,
        successRate: t.successRate,
      });
    }),

    http.get(`${b}/tenant/spend`, ({ request }) => {
      const g = guard(request, opts, "tenant");
      if ("response" in g) return g.response;
      const range = new URL(request.url).searchParams.get("range") as SpendRange | null;
      if (!range || !(range in RANGE_DAYS)) return error(400, "invalid_range", "Range must be 7d, 30d or 90d.");
      const t = db.tenants.find((x) => x.id === g.user.tenantId)!;
      return HttpResponse.json<SpendSeries>({ range, points: t.dailySpend.slice(-RANGE_DAYS[range]) });
    }),

    http.get(`${b}/prices/xlm`, ({ request }) => {
      const g = guard(request, opts, "any");
      if ("response" in g) return g.response;
      const currency = new URL(request.url).searchParams.get("currency") ?? "GBP";
      const rates: Record<string, string> = { GBP: db.priceGbpPerXlm, USD: "0.2710", EUR: "0.2541" };
      const price = rates[currency];
      if (!price) return error(400, "unsupported_currency", `Unsupported currency: ${currency}.`);
      return HttpResponse.json<PriceQuote>({ asset: "XLM", currency, price, asOf: new Date().toISOString() });
    }),
  ];
}
