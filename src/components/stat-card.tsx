import type { ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export function StatCard({ label, value, footer }: { label: string; value: ReactNode; footer?: ReactNode }) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="text-muted-foreground text-sm font-medium">
          <h2>{label}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-1">
        <div className="text-lg font-semibold break-words">{value}</div>
        {footer && <div className="text-muted-foreground text-xs">{footer}</div>}
      </CardContent>
    </Card>
  );
}

export function StatCardSkeleton() {
  return (
    <Card size="sm">
      <CardHeader>
        <Skeleton className="h-4 w-24" />
      </CardHeader>
      <CardContent>
        <Skeleton className="h-6 w-36" />
      </CardContent>
    </Card>
  );
}
