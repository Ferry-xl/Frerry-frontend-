"use client";

import { ArrowLeft, ExternalLink } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ErrorState } from "@/components/query-state";
import { StellarValue } from "@/components/stellar-value";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/api/client";
import type { TransactionDetail, TxTimelineEvent } from "@/lib/api/types";
import { formatDateTime, formatDateTimePrecise } from "@/lib/format-date";
import { formatXlm, toStroops } from "@/lib/stellar/format";
import { stellarExpertAccountUrl, stellarExpertTxUrl } from "@/lib/stellar/network";
import { cn } from "@/lib/utils";
import { useTransaction } from "./api";
import { TxStatusBadge } from "./tx-status";

// Signed XDR is never requested or rendered here by design.

const EVENT_LABEL: Record<TxTimelineEvent["status"], string> = {
  received: "Received by Relay",
  policy_passed: "Passed policy checks",
  policy_rejected: "Rejected by policy",
  submitted: "Fee bump submitted to the network",
  confirmed: "Confirmed in a ledger",
  failed: "Failed on the network",
};

const BAD_EVENTS = new Set<TxTimelineEvent["status"]>(["policy_rejected", "failed"]);

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[12rem_1fr] sm:gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

const dash = <span className="text-muted-foreground">—</span>;

export function TransactionDetailView({ id }: { id: string }) {
  const query = useTransaction(id);

  return (
    <>
      <Button asChild variant="link" className="mb-2 px-0">
        <Link href="/transactions">
          <ArrowLeft aria-hidden /> Transactions
        </Link>
      </Button>

      {query.isPending ? (
        <div className="grid gap-4" aria-busy="true" role="status" aria-label="Loading transaction">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-80 w-full" />
        </div>
      ) : query.isError ? (
        query.error instanceof ApiError && query.error.status === 404 ? (
          <ErrorState error={query.error} title="Transaction not found" />
        ) : (
          <ErrorState error={query.error} onRetry={() => query.refetch()} title="Could not load this transaction" />
        )
      ) : (
        <Detail tx={query.data} />
      )}
    </>
  );
}

function Detail({ tx }: { tx: TransactionDetail }) {
  const refunded = tx.feeCharged ? toStroops(tx.maxFee) - toStroops(tx.feeCharged) : null;

  return (
    <div className="grid gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid gap-1">
          <h1 className="flex flex-wrap items-center gap-3 text-2xl font-semibold tracking-tight">
            Transaction <TxStatusBadge status={tx.status} />
          </h1>
          <p className="text-muted-foreground text-sm">{`Received ${formatDateTime(tx.createdAt)}`}</p>
        </div>
        {tx.feeBumpHash && (
          <Button asChild variant="outline">
            <a href={stellarExpertTxUrl(tx.feeBumpHash)} target="_blank" rel="noopener noreferrer">
              View on Stellar Expert <ExternalLink aria-hidden />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          </Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Details</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 text-sm">
            <Row label="Inner hash">
              <StellarValue value={tx.innerHash} label="inner hash" full />
            </Row>
            <Row label="Fee bump hash">
              {tx.feeBumpHash ? (
                <StellarValue value={tx.feeBumpHash} label="fee bump hash" href={stellarExpertTxUrl(tx.feeBumpHash)} full />
              ) : (
                <span className="text-muted-foreground">Not created</span>
              )}
            </Row>
            <Row label="End user">
              <StellarValue value={tx.endUser} label="end user address" href={stellarExpertAccountUrl(tx.endUser)} full />
            </Row>
            <Row label="Contract ID">{tx.contractId ? <StellarValue value={tx.contractId} label="contract ID" full /> : dash}</Row>
            <Row label="Operation">
              <code className="font-mono text-xs">{tx.operationType}</code>
            </Row>
            <Row label="Maximum fee offered">
              <span className="font-mono tabular-nums">{formatXlm(tx.maxFee)}</span>
            </Row>
            <Row label="Fee charged">
              {tx.feeCharged ? (
                <>
                  <span className="font-mono tabular-nums">{formatXlm(tx.feeCharged)}</span>
                  {refunded !== null && refunded > 0n && (
                    <span className="text-muted-foreground block text-xs">{`${formatXlm(refunded)} below the maximum. Unused Soroban resource fees are refunded by the network.`}</span>
                  )}
                </>
              ) : (
                <span className="text-muted-foreground">{tx.status === "rejected" ? "Nothing charged" : "Not final yet"}</span>
              )}
            </Row>
            <Row label="Ledger">{tx.ledger ? <span className="font-mono tabular-nums">{tx.ledger.toLocaleString("en-GB")}</span> : dash}</Row>
            <Row label="Result code">{tx.resultCode ? <code className="font-mono text-xs">{tx.resultCode}</code> : dash}</Row>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Status timeline</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="grid gap-0">
            {tx.timeline.map((e, i) => (
              <li key={`${e.status}-${i}`} className="relative grid grid-cols-[1rem_1fr] gap-3 pb-5 last:pb-0">
                <span aria-hidden className="relative flex justify-center">
                  <span className={cn("mt-1 size-2.5 rounded-full", BAD_EVENTS.has(e.status) ? "bg-destructive" : "bg-chart-1")} />
                  {i < tx.timeline.length - 1 && <span className="bg-border absolute top-4 bottom-[-0.25rem] w-px" />}
                </span>
                <div className="grid gap-0.5 text-sm">
                  <span className="font-medium">{EVENT_LABEL[e.status]}</span>
                  <time dateTime={e.at} className="text-muted-foreground text-xs">
                    {formatDateTimePrecise(e.at)}
                  </time>
                  {e.detail && <span className="text-muted-foreground">{e.detail}</span>}
                </div>
              </li>
            ))}
            {(tx.status === "pending" || tx.status === "submitted") && (
              <li className="text-muted-foreground pl-7 text-sm" aria-live="polite">
                Waiting for the next update…
              </li>
            )}
          </ol>
        </CardContent>
      </Card>
    </div>
  );
}
