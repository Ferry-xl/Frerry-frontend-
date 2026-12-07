"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { PageHeader } from "@/components/page-header";
import { EmptyState, ErrorState } from "@/components/query-state";
import { StellarValue } from "@/components/stellar-value";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateTime } from "@/lib/format-date";
import { formatXlm } from "@/lib/stellar/format";
import { shorten } from "@/lib/stellar/validate";
import { useTransactions } from "./api";
import { FilterForm } from "./filter-form";
import { filtersFromSearch, filtersToSearch, toFormValues } from "./filters";
import { TxStatusBadge } from "./tx-status";

export function TransactionsView() {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const searchKey = search.toString();
  const filters = useMemo(() => filtersFromSearch(new URLSearchParams(searchKey)), [searchKey]);
  const formValues = useMemo(() => toFormValues(filters), [filters]);
  const query = useTransactions(filters);
  const rows = query.data?.pages.flatMap((p) => p.items) ?? [];
  const filtered = Object.keys(filters).length > 0;

  return (
    <>
      <PageHeader title="Transactions" description="Every transaction your app sent to Relay, newest first." />

      <FilterForm
        values={formValues}
        onApply={(v) => {
          const qs = filtersToSearch(v).toString();
          router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
        }}
      />

      <section aria-labelledby="results-heading" className="mt-6 grid gap-3">
        <h2 id="results-heading" className="sr-only">
          Results
        </h2>
        {query.isPending ? (
          <div className="grid gap-2" aria-busy="true" role="status" aria-label="Loading transactions">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => query.refetch()} title="Could not load transactions" />
        ) : rows.length === 0 ? (
          <EmptyState
            title={filtered ? "No transactions match these filters" : "No transactions yet"}
            description={filtered ? "Try widening the date range or clearing a filter." : "Transactions appear here once your app sends them to Relay."}
          />
        ) : (
          <>
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableCaption className="sr-only">Transactions, newest first. Select a hash to see details.</TableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead>Inner hash</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead>End user</TableHead>
                    <TableHead>Contract</TableHead>
                    <TableHead className="text-right">Fee charged</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((tx) => (
                    <TableRow key={tx.id}>
                      <TableCell>
                        <Link
                          href={`/transactions/${encodeURIComponent(tx.id)}`}
                          className="font-mono text-xs underline underline-offset-4"
                          title={tx.innerHash}
                        >
                          {shorten(tx.innerHash, 8, 6)}
                          <span className="sr-only"> (view details)</span>
                        </Link>
                      </TableCell>
                      <TableCell>
                        <TxStatusBadge status={tx.status} />
                      </TableCell>
                      <TableCell className="whitespace-nowrap">{formatDateTime(tx.createdAt)}</TableCell>
                      <TableCell>
                        <StellarValue value={tx.endUser} label="end user address" />
                      </TableCell>
                      <TableCell>
                        {tx.contractId ? <StellarValue value={tx.contractId} label="contract ID" /> : <span className="text-muted-foreground">—</span>}
                      </TableCell>
                      <TableCell className="text-right font-mono whitespace-nowrap tabular-nums">
                        {tx.feeCharged ? formatXlm(tx.feeCharged) : <span className="text-muted-foreground font-sans">—</span>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="flex items-center gap-3">
              <p className="text-muted-foreground text-sm" aria-live="polite">{`Showing ${rows.length} transaction${rows.length === 1 ? "" : "s"}`}</p>
              {query.hasNextPage && (
                <Button variant="outline" disabled={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>
                  {query.isFetchingNextPage ? "Loading…" : "Load more"}
                </Button>
              )}
            </div>
          </>
        )}
      </section>
    </>
  );
}
