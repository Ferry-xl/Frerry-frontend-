"use client";

import { useId, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from "recharts";
import type { NameType, ValueType } from "recharts/types/component/DefaultTooltipContent";
import { EmptyState, ErrorState } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { SpendPoint, SpendRange } from "@/lib/api/types";
import { formatCount, formatXlm, stroopsToXlmNumber } from "@/lib/stellar/format";
import { useSpendSeries } from "./api";

const RANGES: { value: SpendRange; label: string }[] = [
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "90d", label: "90 days" },
];

const dayFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const fullDayFormat = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

interface ChartRow extends SpendPoint {
  xlm: number;
}

function ChartTooltip({ active, payload }: TooltipContentProps<ValueType, NameType>) {
  const row = payload?.[0]?.payload as ChartRow | undefined;
  if (!active || !row) return null;
  return (
    <div className="bg-popover text-popover-foreground rounded-md border px-3 py-2 text-xs shadow-md">
      <p className="font-medium">{fullDayFormat.format(new Date(row.date))}</p>
      <p className="font-mono tabular-nums">{formatXlm(row.stroops)}</p>
      <p className="text-muted-foreground">{formatCount(row.txCount)} transactions</p>
    </div>
  );
}

export function SpendChart() {
  const [range, setRange] = useState<SpendRange>("30d");
  const [showTable, setShowTable] = useState(false);
  const query = useSpendSeries(range);
  const titleId = useId();
  const rows: ChartRow[] = query.data?.points.map((p) => ({ ...p, xlm: stroopsToXlmNumber(p.stroops) })) ?? [];
  const hasSpend = rows.some((r) => r.xlm > 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2 id={titleId}>Daily spend (XLM)</h2>
        </CardTitle>
        <CardDescription>Fees paid on your behalf, by UTC day.</CardDescription>
        <CardAction>
          <div role="group" aria-label="Date range" className="bg-muted flex rounded-lg p-0.5">
            {RANGES.map((r) => (
              <Button
                key={r.value}
                size="sm"
                variant={range === r.value ? "outline" : "ghost"}
                aria-pressed={range === r.value}
                onClick={() => setRange(r.value)}
              >
                {r.label}
              </Button>
            ))}
          </div>
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-3">
        {query.isPending ? (
          <Skeleton className="h-64 w-full" />
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => query.refetch()} title="Could not load spend" />
        ) : !hasSpend ? (
          <EmptyState title="No spend in this period" description="Fees appear here once Relay sponsors your first transaction." />
        ) : (
          <>
            <div className="h-64" role="img" aria-labelledby={titleId} aria-describedby={`${titleId}-summary`}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                  <defs>
                    <linearGradient id="spendFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.25} />
                      <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(d: string) => dayFormat.format(new Date(d))}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={24}
                    tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                  />
                  <YAxis
                    width={48}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                    tickFormatter={(v: number) => v.toLocaleString("en-GB", { maximumFractionDigits: 2 })}
                  />
                  <Tooltip content={ChartTooltip} cursor={{ stroke: "var(--muted-foreground)", strokeDasharray: "3 3" }} />
                  <Area
                    type="monotone"
                    dataKey="xlm"
                    stroke="var(--chart-1)"
                    strokeWidth={2}
                    fill="url(#spendFill)"
                    activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--card)" }}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <p id={`${titleId}-summary`} className="sr-only">
              {`Spend over the last ${rows.length} days. Use the data table for exact values.`}
            </p>
            <div>
              <Button variant="link" size="sm" className="px-0" aria-expanded={showTable} onClick={() => setShowTable((v) => !v)}>
                {showTable ? "Hide data table" : "Show data table"}
              </Button>
              {showTable && <SpendTable rows={rows} />}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function SpendTable({ rows }: { rows: ChartRow[] }) {
  return (
    <div className="max-h-72 overflow-auto rounded-md border">
      <table className="w-full text-sm">
        <caption className="sr-only">Daily spend</caption>
        <thead className="bg-muted/60 sticky top-0">
          <tr>
            <th scope="col" className="px-3 py-2 text-left font-medium">
              Date
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Spend
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Transactions
            </th>
          </tr>
        </thead>
        <tbody>
          {[...rows].reverse().map((r) => (
            <tr key={r.date} className="border-t">
              <th scope="row" className="px-3 py-1.5 text-left font-normal">
                {fullDayFormat.format(new Date(r.date))}
              </th>
              <td className="px-3 py-1.5 text-right font-mono tabular-nums">{formatXlm(r.stroops)}</td>
              <td className="px-3 py-1.5 text-right tabular-nums">{formatCount(r.txCount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
