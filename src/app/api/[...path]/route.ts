// Same-origin proxy to the Relay backend. The browser never talks to the backend directly,
// so session cookies stay first-party and httpOnly.
import type { NextRequest } from "next/server";
import { backendUrl } from "@/lib/server/backend";
import { isSameOrigin } from "@/lib/server/origin";

const FORWARD_REQUEST_HEADERS = ["accept", "content-type", "cookie", "x-csrf-token", "idempotency-key", "if-match"];
const FORWARD_RESPONSE_HEADERS = ["content-type", "etag", "retry-after", "cache-control"];
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

async function handle(request: NextRequest, ctx: RouteContext<"/api/[...path]">) {
  // CSRF defence in depth: reject cross-site writes before they reach the backend.
  if (!SAFE_METHODS.has(request.method) && !isSameOrigin(request)) {
    return Response.json({ code: "csrf_invalid", message: "Cross-site request blocked." }, { status: 403 });
  }

  const { path } = await ctx.params;
  const target = backendUrl(`/${path.map(encodeURIComponent).join("/")}${request.nextUrl.search}`);

  const headers = new Headers();
  for (const name of FORWARD_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method: request.method,
      headers,
      body: SAFE_METHODS.has(request.method) ? undefined : await request.arrayBuffer(),
      cache: "no-store",
      redirect: "manual",
    });
  } catch {
    return Response.json({ code: "upstream_unavailable", message: "The Relay service is unreachable. Please try again shortly." }, { status: 502 });
  }

  const out = new Headers();
  for (const name of FORWARD_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) out.set(name, value);
  }
  for (const c of upstream.headers.getSetCookie()) out.append("set-cookie", c);
  out.set("cache-control", "no-store");

  return new Response(upstream.status === 204 ? null : upstream.body, { status: upstream.status, headers: out });
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
