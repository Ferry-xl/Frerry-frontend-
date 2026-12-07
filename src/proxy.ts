// Optimistic route gate. Real authorisation happens in the backend and in server layouts.
import { NextResponse, type NextRequest } from "next/server";
import type { Session } from "@/lib/api/types";
import { backendUrl } from "@/lib/server/backend";

const SESSION_COOKIE = "relay_session";
const PUBLIC_PATHS = ["/login", "/invite"];

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (!token) {
    if (isPublic) return NextResponse.next();
    const url = new URL("/login", request.url);
    if (pathname !== "/") url.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(url);
  }

  if (pathname === "/ops" || pathname.startsWith("/ops/")) {
    const res = await fetch(backendUrl("/auth/session"), {
      headers: { cookie: `${SESSION_COOKIE}=${token}`, accept: "application/json" },
      cache: "no-store",
    }).catch(() => null);
    if (res?.status === 401) return NextResponse.redirect(new URL("/login", request.url));
    const session = res?.ok ? ((await res.json()) as Session) : null;
    // Fail closed. 404 rather than 403 so operator routes are not discoverable.
    if (!session?.isOperator) return NextResponse.rewrite(new URL("/__not-found", request.url), { status: 404 });
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|ico|webp)$).*)"],
};
