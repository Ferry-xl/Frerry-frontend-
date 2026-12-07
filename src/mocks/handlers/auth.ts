import { http, HttpResponse } from "msw";
import type { LoginResponse, Session, TotpSetupResponse } from "@/lib/api/types";
import { record } from "../activity";
import { db, MOCK_TOTP_CODE, randomToken, type MockUser } from "../db";
import { checkCsrf, cookie, CSRF_COOKIE, currentUser, error, guard, parseCookies, SESSION_COOKIE, type MockOptions } from "../http";

export function toSession(user: MockUser): Session {
  const tenant = db.tenants.find((t) => t.id === user.tenantId);
  return {
    user: { id: user.id, email: user.email, name: user.name, totpEnabled: user.totpEnabled },
    isOperator: user.isOperator,
    tenant: tenant ? { id: tenant.id, name: tenant.name, status: tenant.status } : null,
    role: user.role,
  };
}

export function startSession(user: MockUser) {
  const token = randomToken();
  user.lastActiveAt = new Date().toISOString();
  db.sessions.set(token, user.id);
  const headers = new Headers();
  headers.append("Set-Cookie", cookie(SESSION_COOKIE, token, { httpOnly: true, maxAge: 60 * 60 * 8 }));
  // Rotate the CSRF token on login.
  headers.append("Set-Cookie", cookie(CSRF_COOKIE, randomToken(16), { sameSite: "Strict" }));
  return HttpResponse.json<LoginResponse>({ status: "ok", session: toSession(user) }, { headers });
}

export function authHandlers(opts: MockOptions) {
  const b = opts.base;
  return [
    http.get(`${b}/auth/csrf`, ({ request }) => {
      const existing = parseCookies(request)[CSRF_COOKIE];
      const token = existing ?? randomToken(16);
      return HttpResponse.json({ token }, { headers: existing ? {} : { "Set-Cookie": cookie(CSRF_COOKIE, token, { sameSite: "Strict" }) } });
    }),

    http.post(`${b}/auth/login`, async ({ request }) => {
      const csrf = checkCsrf(request, opts);
      if (csrf) return csrf;
      const body = (await request.json()) as { email?: string; password?: string };
      const user = db.users.find((u) => u.email === body.email?.toLowerCase() && u.password === body.password);
      // Same message for unknown email and wrong password.
      if (!user) return error(401, "invalid_credentials", "Email or password is incorrect.");
      if (user.totpEnabled) {
        const challengeId = randomToken(12);
        db.challenges.set(challengeId, user.id);
        return HttpResponse.json<LoginResponse>({ status: "totp_required", challengeId });
      }
      return startSession(user);
    }),

    http.post(`${b}/auth/login/totp`, async ({ request }) => {
      const csrf = checkCsrf(request, opts);
      if (csrf) return csrf;
      const body = (await request.json()) as { challengeId?: string; code?: string };
      const userId = body.challengeId ? db.challenges.get(body.challengeId) : undefined;
      const user = db.users.find((u) => u.id === userId);
      if (!user) return error(401, "challenge_expired", "Your sign-in attempt has expired. Please start again.");
      if (body.code !== MOCK_TOTP_CODE) return error(401, "invalid_totp", "That code is not valid. Check your authenticator app and try again.");
      db.challenges.delete(body.challengeId!);
      return startSession(user);
    }),

    http.post(`${b}/auth/logout`, ({ request }) => {
      const csrf = checkCsrf(request, opts);
      if (csrf) return csrf;
      const token = parseCookies(request)[SESSION_COOKIE];
      if (token) db.sessions.delete(token);
      return new HttpResponse(null, {
        status: 204,
        headers: { "Set-Cookie": cookie(SESSION_COOKIE, "", { httpOnly: true, maxAge: 0 }) },
      });
    }),

    http.get(`${b}/auth/session`, ({ request }) => {
      const user = currentUser(request, opts);
      if (!user) return error(401, "unauthenticated", "Please sign in.");
      return HttpResponse.json(toSession(user));
    }),

    http.post(`${b}/auth/totp/setup`, ({ request }) => {
      const g = guard(request, opts, "any");
      if ("response" in g) return g.response;
      if (g.user.totpEnabled) return error(409, "totp_already_enabled", "Two-factor authentication is already on.");
      const secret =
        "JBSWY3DPEHPK3PXP" +
        randomToken(4)
          .toUpperCase()
          .replace(/[^A-Z2-7]/g, "A");
      g.user.pendingTotpSecret = secret;
      return HttpResponse.json<TotpSetupResponse>({
        secret,
        otpauthUrl: `otpauth://totp/Relay:${encodeURIComponent(g.user.email)}?secret=${secret}&issuer=Relay`,
      });
    }),

    http.post(`${b}/auth/totp/confirm`, async ({ request }) => {
      const g = guard(request, opts, "any");
      if ("response" in g) return g.response;
      const { code } = (await request.json()) as { code?: string };
      if (!g.user.pendingTotpSecret) return error(409, "totp_not_started", "Start set-up again.");
      if (code !== MOCK_TOTP_CODE) return error(400, "invalid_totp", "That code is not valid.", { code: "That code is not valid." });
      g.user.totpEnabled = true;
      g.user.pendingTotpSecret = null;
      record(g.user, "totp.enabled");
      return new HttpResponse(null, { status: 204 });
    }),

    http.delete(`${b}/auth/totp`, async ({ request }) => {
      const g = guard(request, opts, "any");
      if ("response" in g) return g.response;
      const { code } = (await request.json()) as { code?: string };
      if (code !== MOCK_TOTP_CODE) return error(400, "invalid_totp", "That code is not valid.", { code: "That code is not valid." });
      g.user.totpEnabled = false;
      record(g.user, "totp.disabled");
      return new HttpResponse(null, { status: 204 });
    }),
  ];
}
