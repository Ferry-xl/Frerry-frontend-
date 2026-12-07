"use client";

import { useState } from "react";
import { PageHeader } from "@/components/page-header";
import { EmptyState, ErrorState } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ActivityCategory } from "@/lib/api/types";
import { formatDateTimePrecise } from "@/lib/format-date";
import { useActivity } from "./api";
import { CATEGORY_LABEL, describeActivity } from "./activity-text";

const FILTERS: { value: ActivityCategory | null; label: string }[] = [
  { value: null, label: "All" },
  ...(Object.entries(CATEGORY_LABEL) as [ActivityCategory, string][]).map(([value, label]) => ({ value, label })),
];

export function ActivityView() {
  const [category, setCategory] = useState<ActivityCategory | null>(null);
  const activity = useActivity(category);
  const rows = activity.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <>
      <PageHeader title="Activity" description="Changes made to this account by your team, and by Relay. Newest first." />
      <div role="group" aria-label="Filter by area" className="bg-muted mb-4 flex w-fit max-w-full flex-wrap rounded-lg p-0.5">
        {FILTERS.map((f) => (
          <Button
            key={f.label}
            size="sm"
            variant={category === f.value ? "outline" : "ghost"}
            aria-pressed={category === f.value}
            onClick={() => setCategory(f.value)}
          >
            {f.label}
          </Button>
        ))}
      </div>

      {activity.isPending ? (
        <div className="grid gap-2" aria-busy="true" aria-label="Loading activity">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      ) : activity.isError ? (
        <ErrorState error={activity.error} onRetry={() => activity.refetch()} title="Could not load activity" />
      ) : rows.length === 0 ? (
        <EmptyState
          title={category ? "No activity in this area" : "No activity yet"}
          description="Changes to keys, policy, webhooks, the team and settings appear here."
        />
      ) : (
        <div className="grid gap-3">
          {/* This wrapper scrolls instead of the Table's own container, and is focusable so keyboard users can scroll it: the rows have no controls. */}
          <div
            className="focus-visible:ring-ring/50 overflow-x-auto rounded-lg border outline-none focus-visible:ring-3 [&_[data-slot=table-container]]:overflow-visible"
            tabIndex={0}
            role="region"
            aria-label="Activity log"
          >
            <Table>
              <TableCaption className="sr-only">Account activity, newest first</TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Who</TableHead>
                  <TableHead>What</TableHead>
                  <TableHead>Area</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="whitespace-nowrap">
                      <time dateTime={e.createdAt}>{formatDateTimePrecise(e.createdAt)}</time>
                    </TableCell>
                    <TableCell>
                      {e.actor ? (
                        <>
                          <span className="font-medium">{e.actor.name}</span>
                          <span className="text-muted-foreground block text-xs">{e.actor.email}</span>
                        </>
                      ) : (
                        <span className="text-muted-foreground">Relay</span>
                      )}
                    </TableCell>
                    <TableCell className="min-w-64 break-words whitespace-normal">{describeActivity(e)}</TableCell>
                    <TableCell className="text-muted-foreground">{CATEGORY_LABEL[e.category] ?? e.category}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {activity.hasNextPage && (
            <Button variant="outline" className="w-fit" disabled={activity.isFetchingNextPage} onClick={() => activity.fetchNextPage()}>
              {activity.isFetchingNextPage ? "Loading…" : "Load more"}
            </Button>
          )}
        </div>
      )}
    </>
  );
}
