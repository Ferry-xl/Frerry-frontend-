import { http, HttpResponse } from "msw";
import type { Budget, DepositInstructions } from "@/lib/api/types";
import { db } from "../db";
import { DEPOSIT_ADDRESS, USDC_ISSUER_TESTNET } from "../fixtures";
import { guard, paginate, type MockOptions } from "../http";

export function budgetHandlers(opts: MockOptions) {
  const b = opts.base;
  const tenant = (tenantId: string | null) => db.tenants.find((t) => t.id === tenantId)!;

  return [
    http.get(`${b}/budget`, ({ request }) => {
      const g = guard(request, opts, "tenant");
      if ("response" in g) return g.response;
      const t = tenant(g.user.tenantId);
      return HttpResponse.json<Budget>({ balance: t.balance.toString(), lowBalanceThreshold: t.lowBalanceThreshold.toString() });
    }),

    http.get(`${b}/budget/deposit-instructions`, ({ request }) => {
      const g = guard(request, opts, "tenant");
      if ("response" in g) return g.response;
      const t = tenant(g.user.tenantId);
      return HttpResponse.json<DepositInstructions>({
        address: DEPOSIT_ADDRESS,
        memoType: "id",
        memo: t.depositMemo,
        assets: [
          { code: "XLM", issuer: null },
          { code: "USDC", issuer: USDC_ISSUER_TESTNET },
        ],
        conversionNote: "USDC deposits are converted to XLM at the market rate when the deposit is confirmed. The rate used is shown against each deposit.",
        minimumDeposit: "100000000",
      });
    }),

    http.get(`${b}/budget/deposits`, ({ request }) => {
      const g = guard(request, opts, "tenant");
      if ("response" in g) return g.response;
      return HttpResponse.json(paginate(tenant(g.user.tenantId).deposits, new URL(request.url), 10));
    }),

    http.get(`${b}/budget/ledger`, ({ request }) => {
      const g = guard(request, opts, "tenant");
      if ("response" in g) return g.response;
      return HttpResponse.json(paginate(tenant(g.user.tenantId).ledger, new URL(request.url)));
    }),
  ];
}
