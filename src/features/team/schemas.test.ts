import { describe, expect, it } from "vitest";
import { acceptInviteSchema, inviteSchema } from "./schemas";

describe("team schemas", () => {
  it("normalises invite emails", () => {
    expect(inviteSchema.parse({ email: "  Pat@Example.COM ", role: "viewer" })).toEqual({ email: "pat@example.com", role: "viewer" });
    expect(inviteSchema.safeParse({ email: "nope", role: "viewer" }).success).toBe(false);
    expect(inviteSchema.safeParse({ email: "a@b.test", role: "admin" }).success).toBe(false);
  });

  it("requires a long, confirmed password", () => {
    expect(acceptInviteSchema.safeParse({ name: "Pat", password: "x".repeat(12), confirm: "x".repeat(12) }).success).toBe(true);
    expect(acceptInviteSchema.safeParse({ name: "Pat", password: "x".repeat(11), confirm: "x".repeat(11) }).success).toBe(false);
    const mismatch = acceptInviteSchema.safeParse({ name: "Pat", password: "x".repeat(12), confirm: "y".repeat(12) });
    expect(mismatch.error?.issues[0].path).toEqual(["confirm"]);
    expect(acceptInviteSchema.safeParse({ name: "  ", password: "x".repeat(12), confirm: "x".repeat(12) }).success).toBe(false);
  });
});
