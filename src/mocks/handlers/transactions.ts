import { http, HttpResponse } from "msw";
import type { Transaction, TransactionDetail, TxStatus } from "@/lib/api/types";
import { db } from "../db";
import { error, guard, paginate, type MockOptions } from "../http";

const STATUSES: TxStatus[] = ["pending", "submitted", "confirmed", "failed", "rejected"];

function summary(tx: TransactionDetail): Transaction {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { timeline, ...rest } = tx;
  return rest;
}

export function transactionHandlers(opts: MockOptions) {
  const b = opts.base;

  return [
    http.get(`${b}/transactions`, ({ request }) => {
      const g = guard(request, opts, "tenant");
      if ("response" in g) return g.response;
      const url = new URL(request.url);
      const q = url.searchParams;
      const status = q.get("status");
      if (status && !STATUSES.includes(status as TxStatus)) return error(400, "invalid_status", "Unknown status.");
      const from = q.get("from"); // inclusive YYYY-MM-DD (UTC)
      const to = q.get("to"); // inclusive YYYY-MM-DD (UTC)
      const endUser = q.get("endUser");
      const contractId = q.get("contractId");
      const hash = q.get("hash")?.toLowerCase();

      const t = db.tenants.find((x) => x.id === g.user.tenantId)!;
      const items = t.transactions.filter((tx) => {
        const day = tx.createdAt.slice(0, 10);
        return (
          (!status || tx.status === status) &&
          (!from || day >= from) &&
          (!to || day <= to) &&
          (!endUser || tx.endUser === endUser) &&
          (!contractId || tx.contractId === contractId) &&
          (!hash || tx.innerHash === hash || tx.feeBumpHash === hash)
        );
      });
      const page = paginate(items, url);
      return HttpResponse.json({ items: page.items.map(summary), nextCursor: page.nextCursor });
    }),

    http.get(`${b}/transactions/:id`, ({ request, params }) => {
      const g = guard(request, opts, "tenant");
      if ("response" in g) return g.response;
      const t = db.tenants.find((x) => x.id === g.user.tenantId)!;
      const tx = t.transactions.find((x) => x.id === params.id);
      if (!tx) return error(404, "not_found", "Transaction not found.");
      return HttpResponse.json<TransactionDetail>(tx);
    }),
  ];
}
