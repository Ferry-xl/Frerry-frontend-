"use client";

import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { ErrorState } from "@/components/query-state";
import { StatCard, StatCardSkeleton } from "@/components/stat-card";
import { StatusBadge } from "@/components/status-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCount, formatXlm } from "@/lib/stellar/format";
import { useOpsSummary } from "./api";

export function OpsHomeView() {
  const summary = useOpsSummary();
  const s = summary.data;
  const attention = s ? s.lowBudgetTenants.length + s.lowSponsors.length : 0;

  return (
    <>
      <PageHeader title="Operator console" description="Manage tenants, budgets and sponsor accounts." />
      {summary.isError ? (
        <ErrorState error={summary.error} onRetry={() => summary.refetch()} title="Could not load the platform summary" />
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {!s ? (
              Array.from({ length: 4 }, (_, i) => <StatCardSkeleton key={i} />)
            ) : (
              <>
                <StatCard label="Active tenants" value={formatCount(s.tenants.active)} footer={`${formatCount(s.tenants.suspended)} suspended`} />
                <StatCard label="Sponsored, last 24 hours" value={formatCount(s.txLast24h)} footer="Fee bump transactions" />
                <StatCard
                  label="Sponsor account balance"
                  value={formatXlm(s.sponsors.totalBalance)}
                  footer={`${s.sponsors.active} active, ${s.sponsors.paused} paused`}
                />
                <StatCard
                  label="Open alerts"
                  value={attention === 0 ? "Nothing" : formatCount(attention)}
                  footer={attention === 0 ? "All budgets and sponsor accounts are healthy" : "See below"}
                />
              </>
            )}
          </div>

          {s && attention > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>
                  <h2>Needs attention</h2>
                </CardTitle>
                <CardDescription>Balances under their alert amount.</CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="divide-y">
                  {s.lowSponsors.map((sp) => (
                    <li key={sp.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                      <span className="flex items-center gap-2">
                        <StatusBadge tone="critical">Sponsor low</StatusBadge>
                        <Link href="/ops/sponsors" className="font-medium underline-offset-4 hover:underline">
                          {sp.label}
                        </Link>
                      </span>
                      <span className="text-muted-foreground font-mono text-xs tabular-nums">{`${formatXlm(sp.balance)} of ${formatXlm(sp.minBalance)} minimum`}</span>
                    </li>
                  ))}
                  {s.lowBudgetTenants.map((t) => (
                    <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                      <span className="flex items-center gap-2">
                        <StatusBadge tone="warning">Budget low</StatusBadge>
                        <Link href={`/ops/tenants/${t.id}`} className="font-medium underline-offset-4 hover:underline">
                          {t.name}
                        </Link>
                      </span>
                      <span className="text-muted-foreground font-mono text-xs tabular-nums">{`${formatXlm(t.balance)}, alert at ${formatXlm(t.lowBalanceThreshold)}`}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </>
  );
}
