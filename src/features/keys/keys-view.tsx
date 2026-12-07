"use client";

import { MoreHorizontal, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { OneTimeSecretDialog } from "@/components/one-time-secret-dialog";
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
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { hasRole, useSession } from "@/features/auth/session-context";
import { ApiError } from "@/lib/api/client";
import type { ApiKey } from "@/lib/api/types";
import { formatDateTime, formatRelative } from "@/lib/format-date";
import { useApiKeys, useCreateKey, useRenameKey, useRevokeKey, useRotateKey } from "./api";
import { KeyLabelDialog } from "./key-label-dialog";

const GRACE_OPTIONS = [
  { value: "0", label: "Immediately" },
  { value: "3600", label: "After 1 hour" },
  { value: "86400", label: "After 24 hours" },
];

function KeyStatus({ apiKey }: { apiKey: ApiKey }) {
  if (apiKey.status === "active") return <StatusBadge tone="good">Active</StatusBadge>;
  if (apiKey.status === "expiring" && apiKey.expiresAt) return <StatusBadge tone="warning">{`Expires ${formatRelative(apiKey.expiresAt)}`}</StatusBadge>;
  return <StatusBadge tone="neutral">Revoked</StatusBadge>;
}

const errorText = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong. Please try again.");

export function KeysView() {
  const session = useSession();
  const canManage = hasRole(session, "developer");
  const keys = useApiKeys();
  const create = useCreateKey();
  const rename = useRenameKey();
  const revoke = useRevokeKey();
  const rotate = useRotateKey();

  const [createOpen, setCreateOpen] = useState(false);
  const [renaming, setRenaming] = useState<ApiKey | null>(null);
  const [revoking, setRevoking] = useState<ApiKey | null>(null);
  const [rotating, setRotating] = useState<ApiKey | null>(null);
  const [grace, setGrace] = useState("86400");
  const [secret, setSecret] = useState<{ title: string; value: string } | null>(null);

  const sorted = [...(keys.data ?? [])].sort(
    (a, b) => Number(a.status === "revoked") - Number(b.status === "revoked") || b.createdAt.localeCompare(a.createdAt),
  );

  return (
    <>
      <PageHeader
        title="API keys"
        description="Your backend uses these keys to send transactions to Relay for sponsorship."
        actions={
          canManage && (
            <Button
              onClick={() => {
                create.reset();
                setCreateOpen(true);
              }}
            >
              <Plus aria-hidden /> Create key
            </Button>
          )
        }
      />

      {!canManage && (
        <Alert className="mb-4">
          <AlertDescription>You have view-only access. Ask an owner or developer to create, rotate or revoke keys.</AlertDescription>
        </Alert>
      )}

      {keys.isPending ? (
        <div className="grid gap-2" aria-busy="true" role="status" aria-label="Loading keys">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : keys.isError ? (
        <ErrorState error={keys.error} onRetry={() => keys.refetch()} title="Could not load API keys" />
      ) : sorted.length === 0 ? (
        <EmptyState
          title="No API keys yet"
          description="Create a key to start sending transactions to Relay."
          action={canManage && <Button onClick={() => setCreateOpen(true)}>Create key</Button>}
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Label</TableHead>
                <TableHead>Key</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Last used</TableHead>
                {canManage && (
                  <TableHead>
                    <span className="sr-only">Actions</span>
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.map((k) => (
                <TableRow key={k.id} className={k.status === "revoked" ? "text-muted-foreground" : undefined}>
                  <TableCell className="font-medium">{k.label}</TableCell>
                  <TableCell>
                    <code className="font-mono text-xs" aria-label={`Key starting ${k.prefix}`}>
                      {k.prefix}…
                    </code>
                  </TableCell>
                  <TableCell>
                    <KeyStatus apiKey={k} />
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {formatDateTime(k.createdAt)}
                    <span className="text-muted-foreground block text-xs">by {k.createdBy}</span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{k.lastUsedAt ? formatRelative(k.lastUsedAt) : "Never"}</TableCell>
                  {canManage && (
                    <TableCell className="text-right">
                      {k.status !== "revoked" && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${k.label}`}>
                              <MoreHorizontal aria-hidden />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onSelect={() => {
                                rename.reset();
                                setRenaming(k);
                              }}
                            >
                              Rename
                            </DropdownMenuItem>
                            {k.status === "active" && (
                              <DropdownMenuItem
                                onSelect={() => {
                                  rotate.reset();
                                  setGrace("86400");
                                  setRotating(k);
                                }}
                              >
                                Rotate
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuItem
                              variant="destructive"
                              onSelect={() => {
                                revoke.reset();
                                setRevoking(k);
                              }}
                            >
                              Revoke
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <KeyLabelDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Create API key"
        description="Give the key a label so you can recognise it later."
        submitLabel="Create key"
        pending={create.isPending}
        error={create.error}
        onSubmit={(label) =>
          create.mutate(label, {
            onSuccess: (res) => {
              setCreateOpen(false);
              setSecret({ title: "Your new API key", value: res.secret });
              create.reset(); // drop the secret from the mutation cache
            },
          })
        }
      />

      <KeyLabelDialog
        open={renaming !== null}
        onOpenChange={(o) => !o && setRenaming(null)}
        title="Rename API key"
        description="Only the label changes. The key itself stays the same."
        submitLabel="Save"
        initialLabel={renaming?.label}
        pending={rename.isPending}
        error={rename.error}
        onSubmit={(label) =>
          renaming &&
          rename.mutate(
            { id: renaming.id, label },
            {
              onSuccess: () => {
                setRenaming(null);
                toast.success("Key renamed.");
              },
            },
          )
        }
      />

      <AlertDialog open={rotating !== null} onOpenChange={(o) => !o && setRotating(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{`Rotate “${rotating?.label ?? ""}”?`}</AlertDialogTitle>
            <AlertDialogDescription>
              Relay issues a new key with the same label. Choose when the current key stops working, so you have time to deploy the new one.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="grace">Current key stops working</Label>
            <Select value={grace} onValueChange={setGrace}>
              <SelectTrigger id="grace" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {GRACE_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {rotate.error && (
            <Alert variant="destructive">
              <AlertDescription>{errorText(rotate.error)}</AlertDescription>
            </Alert>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={rotate.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (!rotating) return;
                rotate.mutate(
                  { id: rotating.id, graceSeconds: Number(grace) },
                  {
                    onSuccess: (res) => {
                      setRotating(null);
                      setSecret({ title: "Your rotated API key", value: res.secret });
                      rotate.reset();
                    },
                  },
                );
              }}
            >
              Rotate key
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={revoking !== null} onOpenChange={(o) => !o && setRevoking(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{`Revoke “${revoking?.label ?? ""}”?`}</AlertDialogTitle>
            <AlertDialogDescription>Requests using this key will be rejected straight away. This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          {revoke.error && (
            <Alert variant="destructive">
              <AlertDescription>{errorText(revoke.error)}</AlertDescription>
            </Alert>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={revoke.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (!revoking) return;
                revoke.mutate(revoking.id, {
                  onSuccess: () => {
                    setRevoking(null);
                    toast.success("Key revoked.");
                  },
                });
              }}
            >
              Revoke key
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <OneTimeSecretDialog title={secret?.title ?? ""} secret={secret?.value ?? null} label="API key" onClose={() => setSecret(null)} />
    </>
  );
}
