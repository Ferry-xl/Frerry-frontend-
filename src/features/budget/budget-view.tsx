"use client";

import { ArrowDownToLine } from "lucide-react";
import Link from "next/link";
import { Amount } from "@/components/amount";
import { PageHeader } from "@/components/page-header";
import { EmptyState, ErrorState } from "@/components/query-state";
import { StatusBadge } from "@/components/status-badge";
import { StellarValue } from "@/components/stellar-value";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useXlmPrice } from "@/features/overview/api";
import { formatDateTime } from "@/lib/format-date";
import { formatXlm, toStroops } from "@/lib/stellar/format";
import { stellarExpertTxUrl } from "@/lib/stellar/network";
import { useBudget, useLedger } from "./api";

export function BudgetView() {
  const budget = useBudget();
  const price = useXlmPrice();
  const ledger = useLedger();
  const entries = ledger.data?.pages.flatMap((p) => p.items) ?? [];
  const low = budget.data && toStroops(budget.data.balance) < toStroops(budget.data.lowBalanceThreshold);

  return (
    <>
      <PageHeader
        title="Budget"
        description="Relay pays network fees for your users from this balance."
        actions={
          <Button asChild>
            <Link href="/budget/top-up">
              <ArrowDownToLine aria-hidden /> Top up
            </Link>
          </Button>
        }
      />

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>
            <h2>Current balance</h2>
          </CardTitle>
          <CardDescription>Held and charged in XLM.</CardDescription>
        </CardHeader>
        <CardContent>
          {budget.isPending ? (
            <Skeleton className="h-10 w-64" />
          ) : budget.isError ? (
            <ErrorState error={budget.error} onRetry={() => budget.refetch()} title="Could not load your balance" />
          ) : (
            <div className="grid gap-2">
              <Amount stroops={budget.data.balance} price={price.data} className="text-2xl font-semibold" />
              <p className="text-muted-foreground flex flex-wrap items-center gap-2 text-sm">
                {low && <StatusBadge tone="warning">Low</StatusBadge>}
                {`Low balance alert at ${formatXlm(budget.data.lowBalanceThreshold)}.`}
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      <section aria-labelledby="history-heading" className="grid gap-3">
        <h2 id="history-heading" className="text-lg font-semibold">
          Top-up history
        </h2>
        {ledger.isPending ? (
          <Skeleton className="h-48 w-full" />
        ) : ledger.isError ? (
          <ErrorState error={ledger.error} onRetry={() => ledger.refetch()} title="Could not load top-up history" />
        ) : entries.length === 0 ? (
          <EmptyState title="No top-ups yet" description="Deposits and adjustments to your budget will appear here." />
        ) : (
          <>
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableCaption className="sr-only">Credits and adjustments to your budget, newest first</TableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Details</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Transaction</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {entries.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell className="whitespace-nowrap">{formatDateTime(e.createdAt)}</TableCell>
                      <TableCell>{e.type === "deposit" ? "Deposit" : "Adjustment"}</TableCell>
                      <TableCell className="min-w-48 whitespace-normal">{e.description}</TableCell>
                      <TableCell className="text-right font-mono whitespace-nowrap tabular-nums">
                        {toStroops(e.amount) > 0n ? "+" : ""}
                        {formatXlm(e.amount)}
                      </TableCell>
                      <TableCell>
                        {e.txHash ? (
                          <StellarValue value={e.txHash} label="deposit transaction hash" href={stellarExpertTxUrl(e.txHash)} />
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {ledger.hasNextPage && (
              <Button variant="outline" className="w-fit" disabled={ledger.isFetchingNextPage} onClick={() => ledger.fetchNextPage()}>
                {ledger.isFetchingNextPage ? "Loading…" : "Load more"}
              </Button>
            )}
          </>
        )}
      </section>
    </>
  );
}
