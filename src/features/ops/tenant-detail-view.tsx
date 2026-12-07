"use client";

import { ArrowLeft, Ban, CircleCheck, Scale } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { EmptyState, ErrorState } from "@/components/query-state";
import { StatCard } from "@/components/stat-card";
import { StatusBadge } from "@/components/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { roleLabel } from "@/features/team/schemas";
import { ApiError } from "@/lib/api/client";
import type { OpsTenantDetail } from "@/lib/api/types";
import { formatDateTime, formatRelative } from "@/lib/format-date";
import { formatCount, formatPercent, formatXlm, toStroops } from "@/lib/stellar/format";
import { useOpsLedger, useOpsTenant, useSetTenantStatus } from "./api";
import { AdjustBudgetDialog } from "./adjust-dialog";
import { ReasonDialog } from "./reason-dialog";
import { TenantStatusBadge } from "./tenants-view";

export function TenantDetailView({ id }: { id: string }) {
  const tenant = useOpsTenant(id);

  if (tenant.isPending)
    return (
      <div className="grid gap-4" aria-busy="true" role="status" aria-label="Loading tenant">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  if (tenant.isError) {
    const notFound = tenant.error instanceof ApiError && tenant.error.status === 404;
    return (
      <>
        <BackLink />
        {notFound ? (
          <EmptyState title="Tenant not found" description="It may have been deleted, or the link is wrong." />
        ) : (
          <ErrorState error={tenant.error} onRetry={() => tenant.refetch()} title="Could not load this tenant" />
        )}
      </>
    );
  }
  return <TenantDetail tenant={tenant.data} />;
}

function BackLink() {
  return (
    <Link href="/ops/tenants" className="text-muted-foreground hover:text-foreground mb-3 inline-flex items-center gap-1 text-sm">
      <ArrowLeft className="size-4" aria-hidden /> All tenants
    </Link>
  );
}

function TenantDetail({ tenant }: { tenant: OpsTenantDetail }) {
  const setStatus = useSetTenantStatus(tenant.id);
  const [adjusting, setAdjusting] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const suspended = tenant.status === "suspended";
  const low = !suspended && toStroops(tenant.balance) < toStroops(tenant.lowBalanceThreshold);

  return (
    <>
      <BackLink />
      <PageHeader
        title={tenant.name}
        description={`${tenant.id} · created ${formatDateTime(tenant.createdAt)}`}
        actions={
          <>
            <Button variant="outline" onClick={() => setAdjusting(true)}>
              <Scale aria-hidden /> Adjust budget
            </Button>
            <Button
              variant={suspended ? "default" : "destructive"}
              onClick={() => {
                setStatus.reset();
                setStatusOpen(true);
              }}
            >
              {suspended ? <CircleCheck aria-hidden /> : <Ban aria-hidden />}
              {suspended ? "Reactivate" : "Suspend"}
            </Button>
          </>
        }
      />

      {suspended && (
        <Alert variant="destructive" className="mb-6">
          <AlertTitle>Suspended</AlertTitle>
          <AlertDescription>{`Relay is not sponsoring transactions for this tenant. Reason: ${tenant.suspendedReason ?? "not recorded"}`}</AlertDescription>
        </Alert>
      )}

      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Budget"
          value={formatXlm(tenant.balance)}
          footer={
            <span className="flex flex-wrap items-center gap-1.5">
              {low && <StatusBadge tone="warning">Low</StatusBadge>}
              {`Alert at ${formatXlm(tenant.lowBalanceThreshold)}`}
            </span>
          }
        />
        <StatCard label="Spent this month" value={formatXlm(tenant.spendMonth)} />
        <StatCard label="Transactions this month" value={formatCount(tenant.txCountMonth)} />
        <StatCard
          label="Success rate"
          value={tenant.txCountMonth ? formatPercent(tenant.successRate) : "—"}
          footer={<TenantStatusBadge status={tenant.status} />}
        />
      </div>

      <section aria-labelledby="ops-members-heading" className="mb-8 grid gap-3">
        <h2 id="ops-members-heading" className="text-lg font-semibold">
          Members
        </h2>
        <div className="rounded-lg border">
          <Table scrollLabel="Members">
            <TableCaption className="sr-only">{`Members of ${tenant.name}`}</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Two-factor</TableHead>
                <TableHead>Last active</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {tenant.members.map((m) => (
                <TableRow key={m.id}>
                  <TableCell>
                    <span className="font-medium">{m.name}</span>
                    <span className="text-muted-foreground block text-xs">{m.email}</span>
                  </TableCell>
                  <TableCell>{roleLabel(m.role)}</TableCell>
                  <TableCell>{m.totpEnabled ? <StatusBadge tone="good">On</StatusBadge> : <StatusBadge tone="warning">Off</StatusBadge>}</TableCell>
                  <TableCell className="whitespace-nowrap">{m.lastActiveAt ? formatRelative(m.lastActiveAt) : "Never"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>

      <LedgerSection tenantId={tenant.id} />

      <p className="mt-6 text-sm">
        <Link href={`/ops/audit?tenant=${encodeURIComponent(tenant.id)}`} className="underline underline-offset-4">
          {`Operator actions on ${tenant.name}`}
        </Link>
      </p>

      <AdjustBudgetDialog tenant={tenant} open={adjusting} onOpenChange={setAdjusting} />
      <ReasonDialog
        open={statusOpen}
        onOpenChange={setStatusOpen}
        title={suspended ? `Reactivate ${tenant.name}?` : `Suspend ${tenant.name}?`}
        description={
          suspended
            ? "Relay starts sponsoring their transactions again straight away."
            : "Relay stops sponsoring their transactions straight away. Their team can still sign in, see their data and top up."
        }
        confirmLabel={suspended ? "Reactivate tenant" : "Suspend tenant"}
        destructive={!suspended}
        pending={setStatus.isPending}
        error={setStatus.error}
        onSubmit={(reason) =>
          setStatus.mutate(
            { action: suspended ? "reactivate" : "suspend", reason },
            {
              onSuccess: (t) => {
                setStatusOpen(false);
                toast.success(t.status === "suspended" ? `${t.name} is suspended.` : `${t.name} is active again.`);
              },
            },
          )
        }
      />
    </>
  );
}

function LedgerSection({ tenantId }: { tenantId: string }) {
  const ledger = useOpsLedger(tenantId);
  const entries = ledger.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <section aria-labelledby="ops-ledger-heading" className="grid gap-3">
      <h2 id="ops-ledger-heading" className="text-lg font-semibold">
        Budget history
      </h2>
      {ledger.isPending ? (
        <Skeleton className="h-48 w-full" />
      ) : ledger.isError ? (
        <ErrorState error={ledger.error} onRetry={() => ledger.refetch()} title="Could not load budget history" />
      ) : entries.length === 0 ? (
        <EmptyState title="No budget history yet" />
      ) : (
        <>
          <div className="rounded-lg border">
            <Table scrollLabel="Budget history">
              <TableCaption className="sr-only">Deposits and adjustments, newest first</TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Details</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="text-right">Balance after</TableHead>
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
                    <TableCell className="text-right font-mono whitespace-nowrap tabular-nums">{formatXlm(e.balanceAfter)}</TableCell>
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
  );
}
