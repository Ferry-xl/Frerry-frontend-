import "server-only";
import { cookies } from "next/headers";
import type { Session } from "@/lib/api/types";
import { backendUrl } from "@/lib/server/backend";

export const SESSION_COOKIE = "relay_session";

/**
 * Resolve the session by asking the backend. Returns null when signed out.
 * Must be called inside a Suspense boundary (it reads cookies).
 */
export async function getSession(): Promise<Session | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const res = await fetch(backendUrl("/auth/session"), {
    headers: { cookie: `${SESSION_COOKIE}=${token}`, accept: "application/json" },
    cache: "no-store",
  });
  if (res.status === 401) return null;
  if (!res.ok) throw new Error(`Session lookup failed: ${res.status}`);
  return (await res.json()) as Session;
}
