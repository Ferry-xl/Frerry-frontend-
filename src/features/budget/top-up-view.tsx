"use client";

import { ArrowLeft, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import { PageHeader } from "@/components/page-header";
import { EmptyState, ErrorState } from "@/components/query-state";
import { StellarValue } from "@/components/stellar-value";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { DepositAsset } from "@/lib/api/types";
import { formatDateTime } from "@/lib/format-date";
import { formatAssetAmount, formatXlm, sep7PayUri } from "@/lib/stellar/format";
import { STELLAR_NETWORK, stellarExpertTxUrl } from "@/lib/stellar/network";
import { useDepositInstructions, useDeposits } from "./api";

export function TopUpView() {
  const instructions = useDepositInstructions();
  const [asset, setAsset] = useState<DepositAsset>("XLM");

  return (
    <>
      <Button asChild variant="link" className="mb-2 px-0">
        <Link href="/budget">
          <ArrowLeft aria-hidden /> Budget
        </Link>
      </Button>
      <PageHeader
        title="Top up"
        description="Send XLM or USDC to Relay's deposit address with your memo. Your budget is credited once the payment is confirmed."
      />

      {instructions.isPending ? (
        <Skeleton className="h-80 w-full" />
      ) : instructions.isError ? (
        <ErrorState error={instructions.error} onRetry={() => instructions.refetch()} title="Could not load deposit details" />
      ) : (
        (() => {
          const d = instructions.data;
          const selected = d.assets.find((a) => a.code === asset) ?? d.assets[0];
          const uri = sep7PayUri({
            destination: d.address,
            memo: d.memo,
            memoType: "MEMO_ID",
            assetCode: selected.code,
            assetIssuer: selected.issuer,
          });
          return (
            <div className="grid gap-6">
              <Alert variant="warning">
                <TriangleAlert aria-hidden />
                <AlertTitle>Always include the memo</AlertTitle>
                <AlertDescription>
                  Payments without your memo cannot be matched to your account automatically. If you send from an exchange, enter the memo in its “memo” or
                  “tag” field.
                </AlertDescription>
              </Alert>

              <Card>
                <CardHeader>
                  <CardTitle>
                    <h2>Deposit details</h2>
                  </CardTitle>
                  <CardDescription>{STELLAR_NETWORK === "public" ? "Stellar public network." : "Stellar testnet. Do not send real funds."}</CardDescription>
                </CardHeader>
                <CardContent className="grid gap-6 md:grid-cols-[1fr_auto]">
                  <div className="grid gap-4 text-sm">
                    <dl className="grid gap-4">
                      <div className="grid gap-1">
                        <dt className="text-muted-foreground">Asset</dt>
                        <dd>
                          <div role="group" aria-label="Asset to send" className="bg-muted flex w-fit rounded-lg p-0.5">
                            {d.assets.map((a) => (
                              <Button
                                key={a.code}
                                size="sm"
                                variant={asset === a.code ? "outline" : "ghost"}
                                aria-pressed={asset === a.code}
                                onClick={() => setAsset(a.code)}
                              >
                                {a.code}
                              </Button>
                            ))}
                          </div>
                        </dd>
                      </div>
                      <div className="grid gap-1">
                        <dt className="text-muted-foreground">Destination address</dt>
                        <dd>
                          <StellarValue value={d.address} label="deposit address" full />
                        </dd>
                      </div>
                      <div className="grid gap-1">
                        <dt className="text-muted-foreground">Memo (ID)</dt>
                        <dd className="flex items-center gap-2">
                          <StellarValue value={d.memo} label="memo" full />
                        </dd>
                      </div>
                      {selected.issuer && (
                        <div className="grid gap-1">
                          <dt className="text-muted-foreground">{`${selected.code} issuer`}</dt>
                          <dd>
                            <StellarValue value={selected.issuer} label={`${selected.code} issuer`} full />
                          </dd>
                        </div>
                      )}
                      <div className="grid gap-1">
                        <dt className="text-muted-foreground">Minimum deposit</dt>
                        <dd className="font-mono">{formatAssetAmount(d.minimumDeposit, selected.code)}</dd>
                      </div>
                    </dl>
                    {selected.code !== "XLM" && <p className="text-muted-foreground">{d.conversionNote}</p>}
                  </div>
                  <figure className="grid justify-items-center gap-2">
                    <div role="img" aria-label={`QR code to pay ${selected.code} to Relay with your memo`} className="rounded-md bg-white p-3">
                      <QRCodeSVG value={uri} size={176} aria-hidden />
                    </div>
                    <figcaption className="text-muted-foreground max-w-48 text-center text-xs">
                      Scan with a Stellar wallet that supports SEP-7. Check the memo before you send.
                    </figcaption>
                  </figure>
                </CardContent>
              </Card>
            </div>
          );
        })()
      )}

      <ConfirmedDeposits />
    </>
  );
}

function ConfirmedDeposits() {
  const deposits = useDeposits();
  const items = deposits.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <section aria-labelledby="deposits-heading" className="mt-8 grid gap-3">
      <div>
        <h2 id="deposits-heading" className="text-lg font-semibold">
          Confirmed deposits
        </h2>
        <p className="text-muted-foreground text-sm">This list refreshes every 30 seconds.</p>
      </div>
      {deposits.isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : deposits.isError ? (
        <ErrorState error={deposits.error} onRetry={() => deposits.refetch()} title="Could not load deposits" />
      ) : items.length === 0 ? (
        <EmptyState title="No deposits yet" description="Deposits appear here once they are confirmed on the network." />
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableCaption className="sr-only">Confirmed deposits, newest first</TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead>Confirmed</TableHead>
                  <TableHead className="text-right">Received</TableHead>
                  <TableHead className="text-right">Credited</TableHead>
                  <TableHead>From</TableHead>
                  <TableHead>Transaction</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell className="whitespace-nowrap">{formatDateTime(d.confirmedAt)}</TableCell>
                    <TableCell className="text-right font-mono whitespace-nowrap tabular-nums">{formatAssetAmount(d.amount, d.asset)}</TableCell>
                    <TableCell className="text-right font-mono whitespace-nowrap tabular-nums">
                      {formatXlm(d.creditedStroops)}
                      {d.rate && <span className="text-muted-foreground block font-sans text-xs">{`at ${d.rate} XLM per ${d.asset}`}</span>}
                    </TableCell>
                    <TableCell>
                      <StellarValue value={d.from} label="sender address" />
                    </TableCell>
                    <TableCell>
                      <StellarValue value={d.txHash} label="deposit transaction hash" href={stellarExpertTxUrl(d.txHash)} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {deposits.hasNextPage && (
            <Button variant="outline" className="w-fit" disabled={deposits.isFetchingNextPage} onClick={() => deposits.fetchNextPage()}>
              {deposits.isFetchingNextPage ? "Loading…" : "Load more"}
            </Button>
          )}
        </>
      )}
    </section>
  );
}
