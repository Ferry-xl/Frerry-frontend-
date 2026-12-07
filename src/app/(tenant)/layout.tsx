import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AppShell } from "@/components/app-shell/app-shell";
import { ShellSkeleton } from "@/components/app-shell/shell-skeleton";
import { SessionProvider } from "@/features/auth/session-context";
import { getSession } from "@/lib/auth/session";

// Server-side gate: only signed-in tenant members render tenant pages.
async function TenantGate({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!session.tenant) redirect("/ops");
  return (
    <SessionProvider session={session}>
      <AppShell area="tenant">{children}</AppShell>
    </SessionProvider>
  );
}

export default function TenantLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <TenantGate>{children}</TenantGate>
    </Suspense>
  );
}
