"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, Info, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { CopyButton } from "@/components/copy-button";
import { FormField } from "@/components/form-field";
import { PageHeader } from "@/components/page-header";
import { EmptyState, ErrorState } from "@/components/query-state";
import { StatusBadge, type Tone } from "@/components/status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { hasRole, useSession } from "@/features/auth/session-context";
import { ApiError } from "@/lib/api/client";
import type { DeliveryStatus, WebhookConfig } from "@/lib/api/types";
import { formatDateTime, formatRelative } from "@/lib/format-date";
import { useDeliveries, useRetryDelivery, useRevealSecret, useRotateSecret, useSaveWebhookUrl, useSendTestEvent, useWebhook } from "./api";

/** Revealed secrets hide themselves after this long. */
const REVEAL_MS = 60_000;

const errorText = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong. Please try again.");

export const webhookUrlSchema = z.object({
  url: z
    .string()
    .trim()
    .refine((v) => {
      if (v === "") return true;
      try {
        const u = new URL(v);
        return u.protocol === "https:" && u.hostname !== "localhost";
      } catch {
        return false;
      }
    }, "Enter a public https:// URL."),
});

export function WebhooksView() {
  const session = useSession();
  const canEdit = hasRole(session, "developer");
  const webhook = useWebhook();

  return (
    <>
      <PageHeader title="Webhooks" description="Relay sends events, such as confirmed transactions and low budget alerts, to your endpoint." />
      {!canEdit && (
        <Alert className="mb-4">
          <Info aria-hidden />
          <AlertDescription>You have view-only access. Ask an owner or developer to change webhook settings.</AlertDescription>
        </Alert>
      )}
      {webhook.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : webhook.isError ? (
        <ErrorState error={webhook.error} onRetry={() => webhook.refetch()} title="Could not load webhook settings" />
      ) : (
        <div className="grid gap-6">
          <EndpointCard config={webhook.data} canEdit={canEdit} />
          <SecretCard config={webhook.data} canEdit={canEdit} />
        </div>
      )}
      <DeliveryLog canEdit={canEdit} />
    </>
  );
}

function EndpointCard({ config, canEdit }: { config: WebhookConfig; canEdit: boolean }) {
  const save = useSaveWebhookUrl();
  const test = useSendTestEvent();
  const form = useForm<{ url: string }>({ resolver: zodResolver(webhookUrlSchema), defaultValues: { url: config.url ?? "" } });
  const { reset } = form;
  useEffect(() => reset({ url: config.url ?? "" }), [config.url, reset]);
  const dirty = form.formState.isDirty;

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Endpoint</h2>
        </CardTitle>
        <CardDescription>{config.url ? "Events are delivered as signed POST requests." : "No endpoint set. Relay is not sending webhooks."}</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          noValidate
          className="grid gap-3"
          onSubmit={form.handleSubmit((v) =>
            save.mutate(v.url || null, {
              onSuccess: () => toast.success(v.url ? "Webhook URL saved." : "Webhook endpoint removed."),
            }),
          )}
        >
          {save.error && (
            <Alert variant="destructive">
              <AlertDescription>{errorText(save.error)}</AlertDescription>
            </Alert>
          )}
          <FormField
            id="webhook-url"
            label="Endpoint URL"
            hint="Must use https. Leave empty to stop sending webhooks."
            error={form.formState.errors.url?.message}
          >
            {(aria) => (
              <Input
                type="url"
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                placeholder="https://"
                disabled={!canEdit}
                {...aria}
                {...form.register("url")}
              />
            )}
          </FormField>
          {canEdit && (
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={!dirty || save.isPending}>
                Save URL
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={!config.url || dirty || test.isPending}
                onClick={() =>
                  test.mutate(undefined, {
                    onSuccess: (d) => toast.success(d.responseCode ? `Test event delivered. Your endpoint replied ${d.responseCode}.` : "Test event queued."),
                    onError: (e) => toast.error(errorText(e)),
                  })
                }
              >
                <Send aria-hidden /> {test.isPending ? "Sending…" : "Send test event"}
              </Button>
              {dirty && <span className="text-muted-foreground self-center text-xs">Save the URL before sending a test.</span>}
            </div>
          )}
        </form>
      </CardContent>
    </Card>
  );
}

function SecretCard({ config, canEdit }: { config: WebhookConfig; canEdit: boolean }) {
  const reveal = useRevealSecret();
  const rotate = useRotateSecret();
  const [secret, setSecret] = useState<string | null>(null);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  function show(value: string) {
    setSecret(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setSecret(null), REVEAL_MS);
  }
  function hide() {
    clearTimeout(timer.current);
    setSecret(null);
  }
  useEffect(() => () => clearTimeout(timer.current), []);

  const masked = `${config.secretPrefix}${"•".repeat(24)}`;

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Signing secret</h2>
        </CardTitle>
        <CardDescription>Use this secret to verify that webhook requests come from Relay. Keep it on your server only.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        <div className="bg-muted flex flex-wrap items-center gap-2 rounded-md p-2">
          <code className="min-w-0 flex-1 font-mono text-xs break-all" aria-live="polite" data-testid="webhook-secret">
            {secret ?? <span aria-label="Signing secret hidden">{masked}</span>}
          </code>
          {canEdit &&
            (secret ? (
              <>
                <CopyButton value={secret} label="signing secret" />
                <Button type="button" variant="outline" size="sm" onClick={hide}>
                  <EyeOff aria-hidden /> Hide
                </Button>
              </>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={reveal.isPending}
                onClick={() =>
                  reveal.mutate(undefined, {
                    onSuccess: (r) => {
                      show(r.secret);
                      reveal.reset();
                    },
                    onError: (e) => toast.error(errorText(e)),
                  })
                }
              >
                <Eye aria-hidden /> Reveal
              </Button>
            ))}
        </div>
        {secret && <p className="text-muted-foreground text-xs">The secret hides again after 60 seconds.</p>}
        {canEdit && (
          <Button type="button" variant="outline" className="w-fit" onClick={() => setConfirmRotate(true)}>
            Rotate secret
          </Button>
        )}
      </CardContent>

      <AlertDialog open={confirmRotate} onOpenChange={setConfirmRotate}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Rotate the signing secret?</AlertDialogTitle>
            <AlertDialogDescription>
              Relay signs new events with the new secret straight away. Update your endpoint promptly, or it will reject events signed with the new secret.
            </AlertDialogDescription>
          </AlertDialogHeader>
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
                rotate.mutate(undefined, {
                  onSuccess: (r) => {
                    setConfirmRotate(false);
                    show(r.secret);
                    rotate.reset();
                    toast.success("Secret rotated. Copy the new secret to your server.");
                  },
                });
              }}
            >
              Rotate secret
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

const DELIVERY_TONE: Record<DeliveryStatus, { tone: Tone; label: string }> = {
  succeeded: { tone: "good", label: "Delivered" },
  retrying: { tone: "warning", label: "Retrying" },
  failed: { tone: "critical", label: "Failed" },
  pending: { tone: "progress", label: "Pending" },
};

const FILTERS: { value: DeliveryStatus | null; label: string }[] = [
  { value: null, label: "All" },
  { value: "succeeded", label: "Delivered" },
  { value: "retrying", label: "Retrying" },
  { value: "failed", label: "Failed" },
];

function DeliveryLog({ canEdit }: { canEdit: boolean }) {
  const [status, setStatus] = useState<DeliveryStatus | null>(null);
  const deliveries = useDeliveries(status);
  const retry = useRetryDelivery();
  const rows = deliveries.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <section aria-labelledby="deliveries-heading" className="mt-8 grid gap-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="deliveries-heading" className="text-lg font-semibold">
            Delivery log
          </h2>
          <p className="text-muted-foreground text-sm">Refreshes every 15 seconds.</p>
        </div>
        <div role="group" aria-label="Filter by status" className="bg-muted flex w-fit flex-wrap rounded-lg p-0.5">
          {FILTERS.map((f) => (
            <Button
              key={f.label}
              size="sm"
              variant={status === f.value ? "outline" : "ghost"}
              aria-pressed={status === f.value}
              onClick={() => setStatus(f.value)}
            >
              {f.label}
            </Button>
          ))}
        </div>
      </div>

      {deliveries.isPending ? (
        <Skeleton className="h-48 w-full" />
      ) : deliveries.isError ? (
        <ErrorState error={deliveries.error} onRetry={() => deliveries.refetch()} title="Could not load deliveries" />
      ) : rows.length === 0 ? (
        <EmptyState title={status ? "No deliveries with this status" : "No deliveries yet"} description="Events sent to your endpoint will appear here." />
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableCaption className="sr-only">Webhook deliveries, newest first</TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead>Sent</TableHead>
                  <TableHead>Event</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Response</TableHead>
                  <TableHead>Attempts</TableHead>
                  <TableHead>Next retry</TableHead>
                  {canEdit && (
                    <TableHead>
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((d) => {
                  const t = DELIVERY_TONE[d.status];
                  return (
                    <TableRow key={d.id}>
                      <TableCell className="whitespace-nowrap">{formatDateTime(d.createdAt)}</TableCell>
                      <TableCell>
                        <code className="font-mono text-xs">{d.event}</code>
                      </TableCell>
                      <TableCell>
                        <StatusBadge tone={t.tone}>{t.label}</StatusBadge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {d.responseCode !== null ? (
                          <span className="font-mono tabular-nums">{`HTTP ${d.responseCode}`}</span>
                        ) : (
                          <span className="text-muted-foreground">{d.error ?? "No response"}</span>
                        )}
                        {d.durationMs !== null && <span className="text-muted-foreground block text-xs">{`${d.durationMs} ms`}</span>}
                      </TableCell>
                      <TableCell className="whitespace-nowrap tabular-nums">{`${d.attempt} of ${d.maxAttempts}`}</TableCell>
                      <TableCell className="whitespace-nowrap">{d.nextRetryAt ? formatRelative(d.nextRetryAt) : "—"}</TableCell>
                      {canEdit && (
                        <TableCell className="text-right">
                          {(d.status === "failed" || d.status === "retrying") && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={retry.isPending && retry.variables === d.id}
                              aria-label={`Retry ${d.event} sent ${formatDateTime(d.createdAt)}`}
                              onClick={() =>
                                retry.mutate(d.id, {
                                  onSuccess: () => toast.success("Delivery queued for retry."),
                                  onError: (e) => toast.error(errorText(e)),
                                })
                              }
                            >
                              Retry now
                            </Button>
                          )}
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          {deliveries.hasNextPage && (
            <Button variant="outline" className="w-fit" disabled={deliveries.isFetchingNextPage} onClick={() => deliveries.fetchNextPage()}>
              {deliveries.isFetchingNextPage ? "Loading…" : "Load more"}
            </Button>
          )}
        </>
      )}
    </section>
  );
}
