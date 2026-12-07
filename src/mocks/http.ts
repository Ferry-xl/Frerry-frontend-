import type { ApiErrorBody } from "@/lib/api/types";
import { db, type MockUser } from "./db";

export const SESSION_COOKIE = "relay_session";
export const CSRF_COOKIE = "relay_csrf";

export interface MockOptions {
  /** Path prefix handlers match, e.g. "*\/v1" for the mock server or "*\/api" in unit tests. */
  base: string;
  /**
   * Strict mode checks cookies exactly like the real backend should.
   * Unit tests run without a cookie jar, so they fall back to db.testSessionUserId
   * and only require the CSRF header to be present.
   */
  strict: boolean;
}

export function parseCookies(request: Request): Record<string, string> {
  const header = request.headers.get("cookie") ?? "";
  return Object.fromEntries(
    header
      .split(";")
      .map((c) => c.trim())
      .filter(Boolean)
      .map((c) => {
        const i = c.indexOf("=");
        return [c.slice(0, i), decodeURIComponent(c.slice(i + 1))];
      }),
  );
}

export function cookie(name: string, value: string, opts: { httpOnly?: boolean; maxAge?: number; sameSite?: "Lax" | "Strict" } = {}): string {
  const parts = [`${name}=${encodeURIComponent(value)}`, "Path=/", "Secure", `SameSite=${opts.sameSite ?? "Lax"}`];
  if (opts.httpOnly) parts.push("HttpOnly");
  if (opts.maxAge !== undefined) parts.push(`Max-Age=${opts.maxAge}`);
  return parts.join("; ");
}

// Typed as plain Response so handlers can mix error and success bodies.
export function error(status: number, code: string, message: string, fields?: ApiErrorBody["fields"]): Response {
  const body: ApiErrorBody = { code, message, fields };
  return Response.json(body, { status });
}

export function currentUser(request: Request, opts: MockOptions): MockUser | null {
  const token = parseCookies(request)[SESSION_COOKIE];
  const userId = token ? db.sessions.get(token) : opts.strict ? undefined : db.testSessionUserId;
  return db.users.find((u) => u.id === userId) ?? null;
}

const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);

/** Double-submit check: header must match the CSRF cookie. Returns an error response or null. */
export function checkCsrf(request: Request, opts: MockOptions) {
  if (SAFE.has(request.method)) return null;
  const header = request.headers.get("x-csrf-token");
  const cookieValue = parseCookies(request)[CSRF_COOKIE];
  const ok = opts.strict ? !!header && header === cookieValue : !!header;
  return ok ? null : error(403, "csrf_invalid", "Your session security token is missing or out of date. Please try again.");
}

type Guarded = { user: MockUser } | { response: Response };

/** Auth + CSRF guard shared by all protected handlers. */
export function guard(request: Request, opts: MockOptions, need: "any" | "tenant" | "operator"): Guarded {
  const csrf = checkCsrf(request, opts);
  if (csrf) return { response: csrf };
  const user = currentUser(request, opts);
  if (!user) return { response: error(401, "unauthenticated", "Please sign in.") };
  if (need === "tenant" && !user.tenantId) return { response: error(403, "forbidden", "This action needs a tenant account.") };
  if (need === "operator" && !user.isOperator) return { response: error(403, "forbidden", "Operator access is required.") };
  return { user };
}

const ROLE_RANK = { viewer: 0, developer: 1, owner: 2 } as const;

/** 403 unless the tenant member has at least this role. */
export function requireRole(user: MockUser, min: keyof typeof ROLE_RANK): Response | null {
  if (user.role && ROLE_RANK[user.role] >= ROLE_RANK[min]) return null;
  return error(403, "forbidden", "Your role does not allow this action.");
}

/** Offset cursor pagination over an in-memory list. */
export function paginate<T>(items: T[], url: URL, defaultLimit = 25): { items: T[]; nextCursor: string | null } {
  const limit = Math.min(Number(url.searchParams.get("limit") ?? defaultLimit) || defaultLimit, 100);
  const start = Number(url.searchParams.get("cursor") ?? 0) || 0;
  const page = items.slice(start, start + limit);
  return { items: page, nextCursor: start + limit < items.length ? String(start + limit) : null };
}
