"use client";

import { MoreHorizontal, UserPlus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { EmptyState, ErrorState } from "@/components/query-state";
import { StatusBadge } from "@/components/status-badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { hasRole, useSession } from "@/features/auth/session-context";
import { ApiError } from "@/lib/api/client";
import type { Invite, InviteWithLink, TeamMember, TeamRole } from "@/lib/api/types";
import { formatDateTime, formatRelative } from "@/lib/format-date";
import { useChangeRole, useCreateInvite, useInvites, useMembers, useRemoveMember, useResendInvite, useRevokeInvite } from "./api";
import { InviteDialog, InviteLinkDialog, RolePicker } from "./invite-dialogs";
import { roleLabel } from "./schemas";

const errorText = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong. Please try again.");
const ROLE_ORDER: Record<TeamRole, number> = { owner: 0, developer: 1, viewer: 2 };
const isExpired = (i: Invite) => Date.parse(i.expiresAt) <= Date.now();

export function TeamView() {
  const session = useSession();
  const isOwner = hasRole(session, "owner");
  const create = useCreateInvite();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [sent, setSent] = useState<{ invite: Invite; link: string } | null>(null);

  const showLink = (res: InviteWithLink) => setSent({ invite: res.invite, link: `${window.location.origin}${res.acceptPath}` });

  return (
    <>
      <PageHeader
        title="Team"
        description="People who can sign in to this Relay account, and what they can do."
        actions={
          isOwner && (
            <Button
              onClick={() => {
                create.reset();
                setInviteOpen(true);
              }}
            >
              <UserPlus aria-hidden /> Invite member
            </Button>
          )
        }
      />

      {!isOwner && (
        <Alert className="mb-4">
          <AlertDescription>Only owners can invite people, change roles or remove members.</AlertDescription>
        </Alert>
      )}

      <MembersSection isOwner={isOwner} selfId={session.user.id} />
      {isOwner && <InvitesSection onLink={showLink} />}

      <InviteDialog
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        pending={create.isPending}
        error={create.error}
        onSubmit={(values) =>
          create.mutate(values, {
            onSuccess: (res) => {
              setInviteOpen(false);
              showLink(res);
              create.reset(); // drop the link from the mutation cache
            },
          })
        }
      />
      <InviteLinkDialog sent={sent} onClose={() => setSent(null)} />
    </>
  );
}

function MembersSection({ isOwner, selfId }: { isOwner: boolean; selfId: string }) {
  const members = useMembers();
  const changeRole = useChangeRole();
  const remove = useRemoveMember();
  const [editing, setEditing] = useState<TeamMember | null>(null);
  const [newRole, setNewRole] = useState<TeamRole>("viewer");
  const [removing, setRemoving] = useState<TeamMember | null>(null);

  const sorted = [...(members.data ?? [])].sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || a.name.localeCompare(b.name));
  const owners = sorted.filter((m) => m.role === "owner").length;

  return (
    <section aria-labelledby="members-heading" className="grid gap-3">
      <h2 id="members-heading" className="text-lg font-semibold">
        Members
      </h2>
      {members.isPending ? (
        <div className="grid gap-2" aria-busy="true" role="status" aria-label="Loading members">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : members.isError ? (
        <ErrorState error={members.error} onRetry={() => members.refetch()} title="Could not load the team" />
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table scrollLabel={isOwner ? undefined : "Members"}>
            <TableCaption className="sr-only">Team members</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Two-factor</TableHead>
                <TableHead>Last active</TableHead>
                {isOwner && (
                  <TableHead>
                    <span className="sr-only">Actions</span>
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.map((m) => {
                const self = m.id === selfId;
                const lastOwner = m.role === "owner" && owners <= 1;
                return (
                  <TableRow key={m.id}>
                    <TableCell>
                      <span className="font-medium">{m.name}</span>
                      {self && <span className="text-muted-foreground ml-1.5 text-xs">(you)</span>}
                      <span className="text-muted-foreground block text-xs">{m.email}</span>
                    </TableCell>
                    <TableCell>{roleLabel(m.role)}</TableCell>
                    <TableCell>{m.totpEnabled ? <StatusBadge tone="good">On</StatusBadge> : <StatusBadge tone="warning">Off</StatusBadge>}</TableCell>
                    <TableCell className="whitespace-nowrap">{m.lastActiveAt ? formatRelative(m.lastActiveAt) : "Never"}</TableCell>
                    {isOwner && (
                      <TableCell className="text-right">
                        {!self && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${m.name}`}>
                                <MoreHorizontal aria-hidden />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                disabled={lastOwner}
                                onSelect={() => {
                                  changeRole.reset();
                                  setNewRole(m.role);
                                  setEditing(m);
                                }}
                              >
                                Change role
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                variant="destructive"
                                disabled={lastOwner}
                                onSelect={() => {
                                  remove.reset();
                                  setRemoving(m);
                                }}
                              >
                                Remove from team
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
      {isOwner && owners === 1 && (
        <p className="text-muted-foreground text-xs">A team needs at least one owner, so the last owner cannot be removed or demoted.</p>
      )}

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <form
            noValidate
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!editing) return;
              if (newRole === editing.role) return setEditing(null);
              changeRole.mutate(
                { id: editing.id, role: newRole },
                {
                  onSuccess: (m) => {
                    setEditing(null);
                    toast.success(`${m.name} is now ${roleLabel(m.role).toLowerCase()}.`);
                  },
                },
              );
            }}
          >
            <DialogHeader>
              <DialogTitle>{`Change role for ${editing?.name ?? ""}`}</DialogTitle>
              <DialogDescription>The change applies straight away, including to sessions they already have open.</DialogDescription>
            </DialogHeader>
            {changeRole.error && (
              <Alert variant="destructive">
                <AlertDescription>{errorText(changeRole.error)}</AlertDescription>
              </Alert>
            )}
            <RolePicker name="member-role" value={newRole} onChange={setNewRole} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={changeRole.isPending}>
                Save role
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={removing !== null} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{`Remove ${removing?.name ?? ""}?`}</AlertDialogTitle>
            <AlertDialogDescription>
              They are signed out straight away and can no longer sign in to this account. API keys they created keep working; revoke them separately if needed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {remove.error && (
            <Alert variant="destructive">
              <AlertDescription>{errorText(remove.error)}</AlertDescription>
            </Alert>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={remove.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (!removing) return;
                remove.mutate(removing.id, {
                  onSuccess: () => {
                    toast.success(`${removing.name} was removed from the team.`);
                    setRemoving(null);
                  },
                });
              }}
            >
              Remove member
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

function InvitesSection({ onLink }: { onLink: (res: InviteWithLink) => void }) {
  const invites = useInvites(true);
  const resend = useResendInvite();
  const revoke = useRevokeInvite();
  const [revoking, setRevoking] = useState<Invite | null>(null);

  return (
    <section aria-labelledby="invites-heading" className="mt-8 grid gap-3">
      <h2 id="invites-heading" className="text-lg font-semibold">
        Invitations
      </h2>
      {invites.isPending ? (
        <Skeleton className="h-24 w-full" />
      ) : invites.isError ? (
        <ErrorState error={invites.error} onRetry={() => invites.refetch()} title="Could not load invitations" />
      ) : invites.data.length === 0 ? (
        <EmptyState title="No open invitations" description="People you invite appear here until they accept." />
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableCaption className="sr-only">Invitations not yet accepted</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Invited</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invites.data.map((i) => (
                <TableRow key={i.id}>
                  <TableCell className="font-medium">{i.email}</TableCell>
                  <TableCell>{roleLabel(i.role)}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    {formatDateTime(i.createdAt)}
                    <span className="text-muted-foreground block text-xs">by {i.invitedBy}</span>
                  </TableCell>
                  <TableCell>
                    {isExpired(i) ? (
                      <StatusBadge tone="neutral">Expired</StatusBadge>
                    ) : (
                      <StatusBadge tone="warning">{`Expires ${formatRelative(i.expiresAt)}`}</StatusBadge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label={`Actions for invitation to ${i.email}`}>
                          <MoreHorizontal aria-hidden />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          disabled={resend.isPending}
                          onSelect={() =>
                            resend.mutate(i.id, {
                              onSuccess: (res) => {
                                onLink(res);
                                resend.reset();
                              },
                              onError: (e) => toast.error(errorText(e)),
                            })
                          }
                        >
                          Resend
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          variant="destructive"
                          onSelect={() => {
                            revoke.reset();
                            setRevoking(i);
                          }}
                        >
                          Cancel invitation
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <AlertDialog open={revoking !== null} onOpenChange={(o) => !o && setRevoking(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{`Cancel the invitation to ${revoking?.email ?? ""}?`}</AlertDialogTitle>
            <AlertDialogDescription>The link in their email stops working. You can invite them again later.</AlertDialogDescription>
          </AlertDialogHeader>
          {revoke.error && (
            <Alert variant="destructive">
              <AlertDescription>{errorText(revoke.error)}</AlertDescription>
            </Alert>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Keep invitation</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={revoke.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (!revoking) return;
                revoke.mutate(revoking.id, {
                  onSuccess: () => {
                    setRevoking(null);
                    toast.success("Invitation cancelled.");
                  },
                });
              }}
            >
              Cancel invitation
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
