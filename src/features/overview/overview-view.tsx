"use client";

import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { Amount } from "@/components/amount";
import { PageHeader } from "@/components/page-header";
import { ErrorState } from "@/components/query-state";
import { StatCard, StatCardSkeleton } from "@/components/stat-card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useSession } from "@/features/auth/session-context";
import { formatCount, formatPercent, formatXlm, toStroops } from "@/lib/stellar/format";
import { useTenantSummary, useXlmPrice } from "./api";
import { SpendChart } from "./spend-chart";

export function OverviewView() {
  const session = useSession();
  const summary = useTenantSummary();
  const price = useXlmPrice();
  const quote = price.data;

  const lowBudget = summary.data && toStroops(summary.data.balance) < toStroops(summary.data.lowBalanceThreshold);

  return (
    <>
      <PageHeader title="Overview" description={`Fee sponsorship for ${session.tenant?.name ?? "your app"}.`} />

      {session.tenant?.status === "suspended" && (
        <Alert variant="destructive" className="mb-4">
          <TriangleAlert aria-hidden />
          <AlertTitle>Your account is suspended</AlertTitle>
          <AlertDescription>Relay is not sponsoring transactions for this account. Contact support to reactivate it.</AlertDescription>
        </Alert>
      )}

      {lowBudget && (
        <Alert variant="warning" className="mb-4">
          <TriangleAlert aria-hidden />
          <AlertTitle>Your budget is running low</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>{`${formatXlm(summary.data.balance)} remaining, below your alert level of ${formatXlm(summary.data.lowBalanceThreshold)}. Top up soon so sponsored transactions are not rejected.`}</span>
            <Button asChild size="sm" variant="outline">
              <Link href="/budget/top-up">Top up</Link>
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <section aria-label="Key figures" className="mb-6">
        {summary.isError ? (
          <ErrorState error={summary.error} onRetry={() => summary.refetch()} title="Could not load your figures" />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
            {summary.isPending ? (
              Array.from({ length: 5 }, (_, i) => <StatCardSkeleton key={i} />)
            ) : (
              <>
                <StatCard label="Budget remaining" value={<Amount stroops={summary.data.balance} price={quote} />} />
                <StatCard label="Spend today" value={<Amount stroops={summary.data.spendToday} price={quote} />} footer="Since 00:00 UTC" />
                <StatCard label="Spend this month" value={<Amount stroops={summary.data.spendMonth} price={quote} />} />
                <StatCard label="Transactions sponsored" value={formatCount(summary.data.txCountMonth)} footer="This month" />
                <StatCard label="Success rate" value={formatPercent(summary.data.successRate)} footer="This month" />
              </>
            )}
          </div>
        )}
        {quote && (
          <p className="text-muted-foreground mt-2 text-xs">
            {`Fiat values are estimates at 1 XLM ≈ ${quote.price} ${quote.currency}. Your budget is held and charged in XLM.`}
          </p>
        )}
      </section>

      <SpendChart />
    </>
  );
}
