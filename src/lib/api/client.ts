import type { ApiErrorBody, CsrfResponse } from "./types";

export const CSRF_COOKIE = "relay_csrf";
export const CSRF_HEADER = "X-CSRF-Token";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export class ApiError extends Error {
  constructor(
    public status: number,
    public body: ApiErrorBody,
  ) {
    super(body.message);
    this.name = "ApiError";
  }
}

let csrfToken: string | null = null;

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.split("; ").find((c) => c.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

function apiUrl(path: string): string {
  // Absolute URL so the same client works in the browser and in jsdom tests.
  return `${window.location.origin}/api${path}`;
}

async function ensureCsrfToken(): Promise<string> {
  const fromCookie = readCookie(CSRF_COOKIE);
  if (fromCookie) return fromCookie;
  if (csrfToken) return csrfToken;
  const res = await fetch(apiUrl("/auth/csrf"), { credentials: "same-origin" });
  if (!res.ok) throw new ApiError(res.status, { code: "csrf_unavailable", message: "Could not start a secure session. Please reload the page." });
  csrfToken = ((await res.json()) as CsrfResponse).token;
  return csrfToken;
}

/** Drop the cached token, e.g. after logout or a CSRF rejection. */
export function resetCsrfToken() {
  csrfToken = null;
}

export interface ApiRequestInit {
  method?: string;
  body?: unknown;
  query?: Record<string, string | number | undefined>;
  signal?: AbortSignal;
  /** Only headers the /api proxy forwards are useful, e.g. Idempotency-Key. */
  headers?: Record<string, string>;
}

/** Browser-side API call through the same-origin /api proxy. */
export async function api<T>(path: string, init: ApiRequestInit = {}): Promise<T> {
  const method = (init.method ?? "GET").toUpperCase();
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body !== undefined) headers.set("Content-Type", "application/json");
  if (!SAFE_METHODS.has(method)) headers.set(CSRF_HEADER, await ensureCsrfToken());

  let url = apiUrl(path);
  if (init.query) {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(init.query)) if (v !== undefined) params.set(k, String(v));
    const qs = params.toString();
    if (qs) url += `?${qs}`;
  }

  const res = await fetch(url, {
    method,
    headers,
    credentials: "same-origin",
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: init.signal,
  });

  if (res.status === 204) return undefined as T;
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const body =
      data && typeof data === "object" && "message" in data ? (data as ApiErrorBody) : { code: "http_error", message: `Request failed (${res.status}).` };
    if (body.code === "csrf_invalid") resetCsrfToken();
    throw new ApiError(res.status, body);
  }
  return data as T;
}
