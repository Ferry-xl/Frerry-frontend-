import type { Metadata } from "next";
import { Suspense } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { AcceptInvite } from "@/features/team/accept-invite";

// The token is a bearer secret: keep it out of Referer headers.
export const metadata: Metadata = { title: "Join your team", referrer: "no-referrer" };

async function InviteFromParams({ params }: { params: PageProps<"/invite/[token]">["params"] }) {
  const { token } = await params;
  return <AcceptInvite token={token} />;
}

export default function InvitePage({ params }: PageProps<"/invite/[token]">) {
  return (
    <main className="bg-muted/40 flex min-h-dvh items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>
            <h1 className="text-xl font-semibold">Join your team on Relay</h1>
          </CardTitle>
          <CardDescription>Set up your account to accept the invitation.</CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense fallback={<Skeleton className="h-72 w-full" />}>
            <InviteFromParams params={params} />
          </Suspense>
        </CardContent>
      </Card>
    </main>
  );
}
