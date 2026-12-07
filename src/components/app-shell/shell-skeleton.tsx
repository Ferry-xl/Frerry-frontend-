import { Skeleton } from "@/components/ui/skeleton";

export function ShellSkeleton() {
  return (
    <div className="flex min-h-dvh" aria-busy="true" role="status" aria-label="Loading">
      <div className="bg-sidebar hidden w-60 border-r md:block" />
      <div className="flex-1">
        <div className="h-14 border-b" />
        <div className="mx-auto grid max-w-6xl gap-4 p-6">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    </div>
  );
}
