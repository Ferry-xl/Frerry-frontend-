"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { Session, TeamRole } from "@/lib/api/types";

const SessionContext = createContext<Session | null>(null);

export function SessionProvider({ session, children }: { session: Session; children: ReactNode }) {
  return <SessionContext value={session}>{children}</SessionContext>;
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useSession must be used inside SessionProvider");
  return session;
}

const RANK: Record<TeamRole, number> = { viewer: 0, developer: 1, owner: 2 };

/** UI hint only; the backend enforces roles. */
export function hasRole(session: Session, min: TeamRole): boolean {
  return session.role !== null && RANK[session.role] >= RANK[min];
}
