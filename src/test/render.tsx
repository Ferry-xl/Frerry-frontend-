import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { SessionProvider } from "@/features/auth/session-context";
import type { Session } from "@/lib/api/types";

export const ownerSession: Session = {
  user: { id: "usr_owner", email: "owner@acme.test", name: "Alex Owner", totpEnabled: false },
  isOperator: false,
  tenant: { id: "ten_acme", name: "Acme Wallet", status: "active" },
  role: "owner",
};

export function renderWithProviders(ui: ReactElement, opts: { session?: Session | null } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const session = opts.session === undefined ? ownerSession : opts.session;
  const tree = <QueryClientProvider client={client}>{session ? <SessionProvider session={session}>{ui}</SessionProvider> : ui}</QueryClientProvider>;
  return { client, ...render(tree) };
}
