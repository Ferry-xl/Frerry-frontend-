import { describe, expect, it } from "vitest";
import type { Session } from "@/lib/api/types";
import { ownerSession } from "@/test/render";
import { landingPath } from "./api";
import { loginSchema, safeNextPath, totpSchema } from "./schemas";

describe("safeNextPath", () => {
  it("keeps same-site relative paths", () => {
    expect(safeNextPath("/settings/security?x=1")).toBe("/settings/security?x=1");
  });

  it.each(["https://evil.test", "//evil.test", "/\\evil.test", "javascript:alert(1)", "", null])("rejects %s", (value) => {
    expect(safeNextPath(value)).toBeNull();
  });
});

describe("landingPath", () => {
  const operator: Session = { ...ownerSession, isOperator: true, tenant: null, role: null };

  it("sends tenants to the overview and operators to the console", () => {
    expect(landingPath(ownerSession, null)).toBe("/");
    expect(landingPath(operator, null)).toBe("/ops");
  });

  it("does not send tenant users to operator routes", () => {
    expect(landingPath(ownerSession, "/ops/tenants")).toBe("/");
    expect(landingPath(operator, "/ops/tenants")).toBe("/ops/tenants");
  });
});

describe("form schemas", () => {
  it("normalises email", () => {
    expect(loginSchema.parse({ email: " Owner@Acme.TEST ", password: "x" }).email).toBe("owner@acme.test");
  });

  it("requires a 6-digit TOTP code", () => {
    expect(totpSchema.safeParse({ code: "12345" }).success).toBe(false);
    expect(totpSchema.safeParse({ code: "123456" }).success).toBe(true);
  });
});
