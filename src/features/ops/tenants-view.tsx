"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { PageHeader } from "@/components/page-header";
import { EmptyState, ErrorState } from "@/components/query-state";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { OpsTenantFilters, TenantStatus } from "@/lib/api/types";
import { formatCount, formatPercent, formatXlm, toStroops } from "@/lib/stellar/format";
import { useOpsTenants } from "./api";

export function TenantStatusBadge({ status }: { status: TenantStatus }) {
  return status === "active" ? <StatusBadge tone="good">Active</StatusBadge> : <StatusBadge tone="critical">Suspended</StatusBadge>;
}

export function TenantsView() {
  const [draft, setDraft] = useState("");
  const [filters, setFilters] = useState<OpsTenantFilters>({});
  const tenants = useOpsTenants(filters);
  const rows = tenants.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <>
      <PageHeader title="Tenants" description="Every organisation using Relay." />
      <form
        role="search"
        className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          setFilters((f) => ({ ...f, q: draft.trim() || undefined }));
        }}
      >
        <div className="grid gap-1.5">
          <Label htmlFor="tenant-search">Name or ID</Label>
          <div className="flex gap-2">
            <Input id="tenant-search" type="search" value={draft} onChange={(e) => setDraft(e.target.value)} className="sm:w-64" />
            <Button type="submit" variant="outline">
              <Search aria-hidden /> Search
            </Button>
          </div>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="tenant-status">Status</Label>
          <Select value={filters.status ?? "all"} onValueChange={(v) => setFilters((f) => ({ ...f, status: v === "all" ? undefined : (v as TenantStatus) }))}>
            <SelectTrigger id="tenant-status" className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="suspended">Suspended</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </form>

      {tenants.isPending ? (
        <Skeleton className="h-64 w-full" role="status" aria-label="Loading tenants" />
      ) : tenants.isError ? (
        <ErrorState error={tenants.error} onRetry={() => tenants.refetch()} title="Could not load tenants" />
      ) : rows.length === 0 ? (
        <EmptyState title="No tenants match" description="Try a different name, ID or status." />
      ) : (
        <div className="grid gap-3">
          <div className="overflow-x-auto rounded-lg border" aria-busy={tenants.isPlaceholderData}>
            <Table>
              <TableCaption className="sr-only">Tenants, by name</TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead>Tenant</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Budget</TableHead>
                  <TableHead className="text-right">Transactions this month</TableHead>
                  <TableHead className="text-right">Success rate</TableHead>
                  <TableHead className="text-right">Members</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((t) => {
                  const low = t.status === "active" && toStroops(t.balance) < toStroops(t.lowBalanceThreshold);
                  return (
                    <TableRow key={t.id}>
                      <TableCell>
                        <Link href={`/ops/tenants/${t.id}`} className="font-medium underline-offset-4 hover:underline">
                          {t.name}
                        </Link>
                        <span className="text-muted-foreground block font-mono text-xs">{t.id}</span>
                      </TableCell>
                      <TableCell>
                        <TenantStatusBadge status={t.status} />
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <span className="font-mono tabular-nums">{formatXlm(t.balance)}</span>
                        {low && (
                          <span className="block">
                            <StatusBadge tone="warning">Low</StatusBadge>
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{formatCount(t.txCountMonth)}</TableCell>
                      <TableCell className="text-right tabular-nums">{t.txCountMonth ? formatPercent(t.successRate) : "—"}</TableCell>
                      <TableCell className="text-right tabular-nums">{t.memberCount}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          {tenants.hasNextPage && (
            <Button variant="outline" className="w-fit" disabled={tenants.isFetchingNextPage} onClick={() => tenants.fetchNextPage()}>
              {tenants.isFetchingNextPage ? "Loading…" : "Load more"}
            </Button>
          )}
        </div>
      )}
    </>
  );
}
