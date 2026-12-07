import { getResponse } from "msw";
import { describe, expect, it } from "vitest";
import { MOCK_PASSWORD } from "../db";
import { createHandlers } from ".";

// Strict handlers behave like the real backend should.
const handlers = createHandlers({ base: "*/v1", strict: true });
const base = "http://mock.test/v1";

function call(path: string, init: RequestInit = {}) {
  return getResponse(handlers, new Request(`${base}${path}`, init)) as Promise<Response>;
}

describe("mock backend (strict)", () => {
  it("rejects writes without a matching CSRF cookie and header", async () => {
    const body = JSON.stringify({ email: "owner@acme.test", password: MOCK_PASSWORD });
    const headers = { "content-type": "application/json" };

    expect((await call("/auth/login", { method: "POST", body, headers })).status).toBe(403);
    const mismatch = await call("/auth/login", { method: "POST", body, headers: { ...headers, "x-csrf-token": "a", cookie: "relay_csrf=b" } });
    expect(mismatch.status).toBe(403);
    const ok = await call("/auth/login", { method: "POST", body, headers: { ...headers, "x-csrf-token": "a", cookie: "relay_csrf=a" } });
    expect(ok.status).toBe(200);
  });

  it("sets an httpOnly secure session cookie on login", async () => {
    const res = await call("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "owner@acme.test", password: MOCK_PASSWORD }),
      headers: { "content-type": "application/json", "x-csrf-token": "a", cookie: "relay_csrf=a" },
    });
    const session = res.headers.getSetCookie().find((c) => c.startsWith("relay_session="));
    expect(session).toMatch(/HttpOnly/);
    expect(session).toMatch(/Secure/);
    expect(session).toMatch(/SameSite=Lax/);
  });

  it("requires a session for tenant data", async () => {
    expect((await call("/tenant/summary")).status).toBe(401);
  });
});

describe("mock backend roles", () => {
  it("forbids viewers from creating keys", async () => {
    const { db } = await import("../db");
    db.sessions.set("tok_viewer", "usr_viewer");
    const res = await call("/keys", {
      method: "POST",
      body: JSON.stringify({ label: "x" }),
      headers: { "content-type": "application/json", "x-csrf-token": "a", cookie: "relay_csrf=a; relay_session=tok_viewer" },
    });
    expect(res.status).toBe(403);
  });
});
