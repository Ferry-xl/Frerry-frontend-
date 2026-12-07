"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { PageHeader } from "@/components/page-header";
import { EmptyState, ErrorState } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { AuditEvent, AuditType } from "@/lib/api/types";
import { formatDateTimePrecise } from "@/lib/format-date";
import { useAudit } from "./api";

const TYPES: { value: AuditType | null; label: string }[] = [
  { value: null, label: "All" },
  { value: "budget", label: "Budget" },
  { value: "tenant", label: "Tenant status" },
  { value: "sponsor", label: "Sponsor accounts" },
];

const ACTION_TEXT: Record<string, (e: AuditEvent) => string> = {
  "budget.adjusted": (e) => `Adjusted budget by ${e.target ?? "an unknown amount"}`,
  "tenant.suspended": () => "Suspended tenant",
  "tenant.reactivated": () => "Reactivated tenant",
  "sponsor.paused": (e) => `Paused ${e.target ?? "a sponsor account"}`,
  "sponsor.resumed": (e) => `Resumed ${e.target ?? "a sponsor account"}`,
};

export const describeAudit = (e: AuditEvent) => ACTION_TEXT[e.action]?.(e) ?? [e.action, e.target].filter(Boolean).join(" · ");

export function AuditView() {
  const search = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const tenantId = search.get("tenant") ?? undefined;
  const [type, setType] = useState<AuditType | null>(null);
  const audit = useAudit({ type: type ?? undefined, tenantId });
  const rows = audit.data?.pages.flatMap((p) => p.items) ?? [];
  const tenantName = rows.find((e) => e.tenant?.id === tenantId)?.tenant?.name ?? tenantId;

  return (
    <>
      <PageHeader title="Audit log" description="Every action taken in the operator console, with who did it and why. Entries cannot be edited or deleted." />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Filter by type" className="bg-muted flex w-fit max-w-full flex-wrap rounded-lg p-0.5">
          {TYPES.map((t) => (
            <Button key={t.label} size="sm" variant={type === t.value ? "outline" : "ghost"} aria-pressed={type === t.value} onClick={() => setType(t.value)}>
              {t.label}
            </Button>
          ))}
        </div>
        {tenantId && (
          <span className="flex items-center gap-1 rounded-full border py-0.5 pr-1 pl-3 text-sm">
            {`Tenant: ${tenantName}`}
            <Button size="icon-sm" variant="ghost" aria-label="Show all tenants" onClick={() => router.replace(pathname, { scroll: false })}>
              <X aria-hidden />
            </Button>
          </span>
        )}
      </div>

      {audit.isPending ? (
        <Skeleton className="h-64 w-full" role="status" aria-label="Loading audit log" />
      ) : audit.isError ? (
        <ErrorState error={audit.error} onRetry={() => audit.refetch()} title="Could not load the audit log" />
      ) : rows.length === 0 ? (
        <EmptyState title="No matching entries" description="Operator actions appear here as soon as they are taken." />
      ) : (
        <div className="grid gap-3">
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableCaption className="sr-only">Operator actions, newest first</TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Operator</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Tenant</TableHead>
                  <TableHead>Reason</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="whitespace-nowrap">
                      <time dateTime={e.createdAt}>{formatDateTimePrecise(e.createdAt)}</time>
                    </TableCell>
                    <TableCell>
                      <span className="font-medium">{e.actor.name}</span>
                      <span className="text-muted-foreground block text-xs">{e.actor.email}</span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{describeAudit(e)}</TableCell>
                    <TableCell>
                      {e.tenant ? (
                        <Link href={`/ops/tenants/${e.tenant.id}`} className="underline-offset-4 hover:underline">
                          {e.tenant.name}
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="min-w-64 break-words whitespace-normal">{e.reason}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {audit.hasNextPage && (
            <Button variant="outline" className="w-fit" disabled={audit.isFetchingNextPage} onClick={() => audit.fetchNextPage()}>
              {audit.isFetchingNextPage ? "Loading…" : "Load more"}
            </Button>
          )}
        </div>
      )}
    </>
  );
}
