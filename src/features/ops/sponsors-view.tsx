"use client";

import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { ErrorState } from "@/components/query-state";
import { StatusBadge } from "@/components/status-badge";
import { StellarValue } from "@/components/stellar-value";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { SponsorAccount } from "@/lib/api/types";
import { formatRelative } from "@/lib/format-date";
import { formatCount, formatXlm, toStroops } from "@/lib/stellar/format";
import { stellarExpertAccountUrl } from "@/lib/stellar/network";
import { useSetSponsorStatus, useSponsors } from "./api";
import { ReasonDialog } from "./reason-dialog";

const isLow = (s: SponsorAccount) => toStroops(s.balance) < toStroops(s.minBalance);

export function SponsorsView() {
  const sponsors = useSponsors();
  const setStatus = useSetSponsorStatus();
  const [acting, setActing] = useState<SponsorAccount | null>(null);
  const pausing = acting?.status === "active";

  return (
    <>
      <PageHeader
        title="Sponsor accounts"
        description="Relay's own Stellar accounts that pay fees for fee bump transactions. Fund them by sending XLM to the address; their secret keys stay in the key store and never appear here."
      />
      {sponsors.isPending ? (
        <Skeleton className="h-64 w-full" role="status" aria-label="Loading sponsor accounts" />
      ) : sponsors.isError ? (
        <ErrorState error={sponsors.error} onRetry={() => sponsors.refetch()} title="Could not load sponsor accounts" />
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableCaption className="sr-only">Sponsor accounts. Refreshes every 30 seconds.</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>Account</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Balance</TableHead>
                <TableHead className="text-right">In flight</TableHead>
                <TableHead className="text-right">Last 24 hours</TableHead>
                <TableHead>Last used</TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sponsors.data.map((s) => (
                <TableRow key={s.id}>
                  <TableCell>
                    <span className="font-medium">{s.label}</span>
                    <span className="block">
                      <StellarValue value={s.publicKey} label={`${s.label} address`} href={stellarExpertAccountUrl(s.publicKey)} />
                    </span>
                  </TableCell>
                  <TableCell className="max-w-64 whitespace-normal">
                    {s.status === "active" ? <StatusBadge tone="good">Active</StatusBadge> : <StatusBadge tone="neutral">Paused</StatusBadge>}
                    {s.pausedReason && <span className="text-muted-foreground mt-1 block text-xs">{s.pausedReason}</span>}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <span className="font-mono tabular-nums">{formatXlm(s.balance)}</span>
                    {isLow(s) ? (
                      <span className="mt-1 block">
                        <StatusBadge tone="critical">{`Below ${formatXlm(s.minBalance)}`}</StatusBadge>
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{s.inFlight}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatCount(s.txLast24h)}</TableCell>
                  <TableCell className="whitespace-nowrap">{s.lastUsedAt ? formatRelative(s.lastUsedAt) : "Never"}</TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      aria-label={`${s.status === "active" ? "Pause" : "Resume"} ${s.label}`}
                      onClick={() => {
                        setStatus.reset();
                        setActing(s);
                      }}
                    >
                      {s.status === "active" ? "Pause" : "Resume"}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <ReasonDialog
        open={acting !== null}
        onOpenChange={(o) => !o && setActing(null)}
        title={pausing ? `Pause ${acting?.label ?? ""}?` : `Resume ${acting?.label ?? ""}?`}
        description={
          pausing
            ? "Relay stops sending new fee bumps through this account. Fee bumps already in flight still settle. Other active accounts take the load."
            : "Relay starts sending fee bumps through this account again."
        }
        confirmLabel={pausing ? "Pause account" : "Resume account"}
        destructive={pausing}
        pending={setStatus.isPending}
        error={setStatus.error}
        onSubmit={(reason) =>
          acting &&
          setStatus.mutate(
            { id: acting.id, action: pausing ? "pause" : "resume", reason },
            {
              onSuccess: (s) => {
                setActing(null);
                toast.success(s.status === "paused" ? `${s.label} is paused.` : `${s.label} is active again.`);
              },
            },
          )
        }
      />
    </>
  );
}
