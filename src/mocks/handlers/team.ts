import { http, HttpResponse } from "msw";
import type { Invite, InvitePreview, InviteWithLink, TeamMember, TeamRole } from "@/lib/api/types";
import { record } from "../activity";
import { db, randomToken, type MockInvite, type MockUser } from "../db";
import { checkCsrf, error, guard, requireRole, type MockOptions } from "../http";
import { startSession } from "./auth";

const ROLES: TeamRole[] = ["owner", "developer", "viewer"];
const INVITE_TTL_MS = 7 * 86_400_000;
const MIN_PASSWORD = 12;

const toMember = (u: MockUser): TeamMember => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role!,
  totpEnabled: u.totpEnabled,
  joinedAt: u.joinedAt,
  lastActiveAt: u.lastActiveAt,
});

// Never expose the token or tenant id in list responses.
const toInvite = (i: MockInvite): Invite => ({
  id: i.id,
  email: i.email,
  role: i.role,
  invitedBy: i.invitedBy,
  createdAt: i.createdAt,
  expiresAt: i.expiresAt,
});
const withLink = (i: MockInvite): InviteWithLink => ({ invite: toInvite(i), acceptPath: `/invite/${i.token}` });
const isExpired = (i: MockInvite) => Date.parse(i.expiresAt) <= Date.now();

const membersOf = (tenantId: string) => db.users.filter((u) => u.tenantId === tenantId);
const ownerCount = (tenantId: string) => membersOf(tenantId).filter((u) => u.role === "owner").length;

function endSessions(userId: string) {
  for (const [token, id] of db.sessions) if (id === userId) db.sessions.delete(token);
}

function findOpenInvite(token: string) {
  const invite = db.invites.find((i) => i.token === token);
  if (!invite) return { response: error(404, "invite_not_found", "This invitation link is not valid. It may have been cancelled or already used.") };
  if (isExpired(invite)) return { response: error(410, "invite_expired", "This invitation has expired. Ask the person who invited you to send a new one.") };
  return { invite };
}

export function teamHandlers(opts: MockOptions) {
  const b = opts.base;

  return [
    http.get(`${b}/team/members`, ({ request }) => {
      const g = guard(request, opts, "tenant");
      if ("response" in g) return g.response;
      return HttpResponse.json({ items: membersOf(g.user.tenantId!).map(toMember) });
    }),

    http.patch(`${b}/team/members/:id`, async ({ request, params }) => {
      const g = guard(request, opts, "tenant");
      if ("response" in g) return g.response;
      const denied = requireRole(g.user, "owner");
      if (denied) return denied;
      const member = membersOf(g.user.tenantId!).find((u) => u.id === params.id);
      if (!member) return error(404, "not_found", "Member not found.");
      if (member.id === g.user.id) return error(409, "own_role", "You cannot change your own role. Ask another owner.");
      const { role } = (await request.json()) as { role?: TeamRole };
      if (!role || !ROLES.includes(role)) return error(400, "invalid_role", "Choose a role.", { role: "Choose a role." });
      if (member.role === "owner" && role !== "owner" && ownerCount(member.tenantId!) <= 1) return error(409, "last_owner", "A team needs at least one owner.");
      const before = member.role;
      member.role = role;
      if (before !== role) record(g.user, "member.role_changed", { target: member.email, detail: `${before} → ${role}` });
      return HttpResponse.json(toMember(member));
    }),

    http.delete(`${b}/team/members/:id`, ({ request, params }) => {
      const g = guard(request, opts, "tenant");
      if ("response" in g) return g.response;
      const denied = requireRole(g.user, "owner");
      if (denied) return denied;
      const member = membersOf(g.user.tenantId!).find((u) => u.id === params.id);
      if (!member) return error(404, "not_found", "Member not found.");
      if (member.id === g.user.id) return error(409, "remove_self", "You cannot remove yourself. Ask another owner.");
      if (member.role === "owner" && ownerCount(member.tenantId!) <= 1) return error(409, "last_owner", "A team needs at least one owner.");
      db.users = db.users.filter((u) => u.id !== member.id);
      endSessions(member.id);
      record(g.user, "member.removed", { target: member.email });
      return new HttpResponse(null, { status: 204 });
    }),

    http.get(`${b}/team/invites`, ({ request }) => {
      const g = guard(request, opts, "tenant");
      if ("response" in g) return g.response;
      const denied = requireRole(g.user, "owner");
      if (denied) return denied;
      const items = db.invites.filter((i) => i.tenantId === g.user.tenantId).map(toInvite);
      return HttpResponse.json({ items });
    }),

    http.post(`${b}/team/invites`, async ({ request }) => {
      const g = guard(request, opts, "tenant");
      if ("response" in g) return g.response;
      const denied = requireRole(g.user, "owner");
      if (denied) return denied;
      const body = (await request.json()) as { email?: string; role?: TeamRole };
      const email = body.email?.trim().toLowerCase() ?? "";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        return error(400, "invalid_email", "Enter a valid email address.", { email: "Enter a valid email address." });
      if (!body.role || !ROLES.includes(body.role)) return error(400, "invalid_role", "Choose a role.", { role: "Choose a role." });
      const existing = db.users.find((u) => u.email === email);
      if (existing?.tenantId === g.user.tenantId)
        return error(409, "already_member", "This person is already on your team.", { email: "This person is already on your team." });
      if (existing) return error(409, "email_in_use", "This email already has a Relay account.", { email: "This email already has a Relay account." });
      if (db.invites.some((i) => i.tenantId === g.user.tenantId && i.email === email && !isExpired(i)))
        return error(409, "already_invited", "There is already an open invitation for this email. Resend it instead.", {
          email: "There is already an open invitation for this email.",
        });
      // Replace any expired invite for the same address.
      db.invites = db.invites.filter((i) => !(i.tenantId === g.user.tenantId && i.email === email));
      const now = Date.now();
      const invite: MockInvite = {
        id: `inv_${randomToken(6)}`,
        tenantId: g.user.tenantId!,
        token: randomToken(24),
        email,
        role: body.role,
        invitedBy: g.user.name,
        createdAt: new Date(now).toISOString(),
        expiresAt: new Date(now + INVITE_TTL_MS).toISOString(),
      };
      db.invites.unshift(invite);
      record(g.user, "member.invited", { target: email, detail: body.role });
      return HttpResponse.json<InviteWithLink>(withLink(invite), { status: 201, headers: { "Cache-Control": "no-store" } });
    }),

    http.post(`${b}/team/invites/:id/resend`, ({ request, params }) => {
      const g = guard(request, opts, "tenant");
      if ("response" in g) return g.response;
      const denied = requireRole(g.user, "owner");
      if (denied) return denied;
      const invite = db.invites.find((i) => i.id === params.id && i.tenantId === g.user.tenantId);
      if (!invite) return error(404, "not_found", "Invitation not found.");
      // A new token invalidates the old link.
      const now = Date.now();
      Object.assign(invite, { token: randomToken(24), createdAt: new Date(now).toISOString(), expiresAt: new Date(now + INVITE_TTL_MS).toISOString() });
      record(g.user, "invite.resent", { target: invite.email });
      return HttpResponse.json<InviteWithLink>(withLink(invite), { headers: { "Cache-Control": "no-store" } });
    }),

    http.delete(`${b}/team/invites/:id`, ({ request, params }) => {
      const g = guard(request, opts, "tenant");
      if ("response" in g) return g.response;
      const denied = requireRole(g.user, "owner");
      if (denied) return denied;
      const invite = db.invites.find((i) => i.id === params.id && i.tenantId === g.user.tenantId);
      if (!invite) return error(404, "not_found", "Invitation not found.");
      db.invites = db.invites.filter((i) => i !== invite);
      record(g.user, "invite.revoked", { target: invite.email });
      return new HttpResponse(null, { status: 204 });
    }),

    // Public: the token is the credential.
    http.get(`${b}/invites/:token`, ({ params }) => {
      const found = findOpenInvite(String(params.token));
      if ("response" in found) return found.response;
      const { invite } = found;
      const tenant = db.tenants.find((t) => t.id === invite.tenantId)!;
      return HttpResponse.json<InvitePreview>(
        { tenantName: tenant.name, email: invite.email, role: invite.role, invitedBy: invite.invitedBy, expiresAt: invite.expiresAt },
        { headers: { "Cache-Control": "no-store" } },
      );
    }),

    http.post(`${b}/invites/:token/accept`, async ({ request, params }) => {
      const csrf = checkCsrf(request, opts);
      if (csrf) return csrf;
      const found = findOpenInvite(String(params.token));
      if ("response" in found) return found.response;
      const { invite } = found;
      const body = (await request.json()) as { name?: string; password?: string };
      const name = body.name?.trim() ?? "";
      const fields: Record<string, string> = {};
      if (name.length < 1 || name.length > 80) fields.name = "Enter your name.";
      if (!body.password || body.password.length < MIN_PASSWORD) fields.password = `Use at least ${MIN_PASSWORD} characters.`;
      if (Object.keys(fields).length) return error(400, "invalid_account", "Check the highlighted fields.", fields);
      if (db.users.some((u) => u.email === invite.email)) return error(409, "email_in_use", "This email already has a Relay account. Sign in instead.");

      const now = new Date().toISOString();
      const user: MockUser = {
        id: `usr_${randomToken(6)}`,
        email: invite.email,
        name,
        password: body.password!,
        totpEnabled: false,
        pendingTotpSecret: null,
        isOperator: false,
        tenantId: invite.tenantId,
        role: invite.role,
        joinedAt: now,
        lastActiveAt: now,
      };
      db.users.push(user);
      db.invites = db.invites.filter((i) => i !== invite);
      record(user, "invite.accepted", { target: user.email, detail: user.role });
      return startSession(user);
    }),
  ];
}
