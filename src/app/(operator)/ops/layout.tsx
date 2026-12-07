import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { AppShell } from "@/components/app-shell/app-shell";
import { ShellSkeleton } from "@/components/app-shell/shell-skeleton";
import { SessionProvider } from "@/features/auth/session-context";
import { getSession } from "@/lib/auth/session";

// Server-side gate, independent of proxy.ts: non-operators get a 404.
async function OperatorGate({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!session.isOperator) notFound();
  return (
    <SessionProvider session={session}>
      <AppShell area="operator">{children}</AppShell>
    </SessionProvider>
  );
}

export default function OperatorLayout({ children }: LayoutProps<"/ops">) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <OperatorGate>{children}</OperatorGate>
    </Suspense>
  );
}
