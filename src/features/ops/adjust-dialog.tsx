"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { FormField } from "@/components/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api/client";
import type { OpsTenantDetail } from "@/lib/api/types";
import { formatXlm, toStroops } from "@/lib/stellar/format";
import { useAdjustBudget } from "./api";
import { textareaClass } from "./reason-dialog";
import { adjustmentSchema, MAX_REASON, signedStroops, type AdjustmentValues } from "./schemas";

const EMPTY: AdjustmentValues = { direction: "credit", amount: "", reason: "" };

interface Review {
  amount: bigint;
  reason: string;
  /** One key per reviewed adjustment, reused if the request is retried. */
  idempotencyKey: string;
}

export function AdjustBudgetDialog({ tenant, open, onOpenChange }: { tenant: OpsTenantDetail; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="sm:max-w-lg">
        {/* Content unmounts when the dialog closes, so each opening starts with a fresh form, review and mutation. */}
        <AdjustBody tenant={tenant} onBusy={setBusy} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function AdjustBody({ tenant, onBusy, onDone }: { tenant: OpsTenantDetail; onBusy: (b: boolean) => void; onDone: () => void }) {
  const adjust = useAdjustBudget(tenant.id);
  const form = useForm<AdjustmentValues>({ resolver: zodResolver(adjustmentSchema), defaultValues: EMPTY });
  const [review, setReview] = useState<Review | null>(null);
  const direction = useWatch({ control: form.control, name: "direction" });

  const before = toStroops(tenant.balance);
  const after = review ? before + review.amount : before;
  const errors = form.formState.errors;
  const serverError =
    adjust.error instanceof ApiError ? adjust.error.message : adjust.error ? "Something went wrong. You can retry safely: it will not be applied twice." : null;

  return review === null ? (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={form.handleSubmit((v) => {
        adjust.reset();
        setReview({ amount: signedStroops(v), reason: v.reason.trim(), idempotencyKey: crypto.randomUUID() });
      })}
    >
      <DialogHeader>
        <DialogTitle>{`Adjust budget for ${tenant.name}`}</DialogTitle>
        <DialogDescription>
          Credits and debits show in the tenant&apos;s budget history with your reason. Use them for refunds, goodwill and corrections.
        </DialogDescription>
      </DialogHeader>
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">Type</legend>
        <div className="flex gap-4">
          {(["credit", "debit"] as const).map((d) => (
            <label key={d} className="flex items-center gap-2 text-sm">
              <input type="radio" value={d} className="accent-primary size-4" {...form.register("direction")} />
              {d === "credit" ? "Credit (add XLM)" : "Debit (remove XLM)"}
            </label>
          ))}
        </div>
      </fieldset>
      <FormField id="adjust-amount" label="Amount (XLM)" hint={`Current balance ${formatXlm(tenant.balance)}.`} error={errors.amount?.message}>
        {(aria) => <Input inputMode="decimal" autoComplete="off" className="max-w-48" {...aria} {...form.register("amount")} />}
      </FormField>
      <FormField
        id="adjust-reason"
        label="Reason"
        hint={`Shown to the tenant and kept in the audit log. ${direction === "debit" ? "Explain why XLM is being removed." : "Include a ticket or incident reference."}`}
        error={errors.reason?.message}
      >
        {(aria) => <textarea className={textareaClass} maxLength={MAX_REASON} {...aria} {...form.register("reason")} />}
      </FormField>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">Review adjustment</Button>
      </DialogFooter>
    </form>
  ) : (
    <div className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Confirm adjustment</DialogTitle>
        <DialogDescription>{`This changes the budget of ${tenant.name} straight away.`}</DialogDescription>
      </DialogHeader>
      {serverError && (
        <Alert variant="destructive">
          <AlertDescription>{serverError}</AlertDescription>
        </Alert>
      )}
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-md border p-3 text-sm">
        <dt className="text-muted-foreground">Balance now</dt>
        <dd className="font-mono tabular-nums">{formatXlm(before)}</dd>
        <dt className="text-muted-foreground">{review.amount > 0n ? "Credit" : "Debit"}</dt>
        <dd className="font-mono font-semibold tabular-nums">{`${review.amount > 0n ? "+" : ""}${formatXlm(review.amount)}`}</dd>
        <dt className="text-muted-foreground">Balance after</dt>
        <dd className="font-mono tabular-nums">{formatXlm(after)}</dd>
        <dt className="text-muted-foreground">Reason</dt>
        <dd className="break-words">{review.reason}</dd>
      </dl>
      {after < 0n && <p className="text-destructive text-sm">This debit would take the balance below zero, so it will be refused.</p>}
      <DialogFooter>
        <Button type="button" variant="outline" disabled={adjust.isPending} onClick={() => setReview(null)}>
          Back
        </Button>
        <Button
          disabled={adjust.isPending}
          variant={review.amount < 0n ? "destructive" : "default"}
          onClick={() => {
            onBusy(true);
            adjust.mutate(
              { amount: review.amount.toString(), reason: review.reason, idempotencyKey: review.idempotencyKey },
              {
                onSuccess: (res) => {
                  onDone();
                  toast.success(`Budget adjusted. New balance ${formatXlm(res.balance)}.`);
                },
                onSettled: () => onBusy(false),
              },
            );
          }}
        >
          {adjust.isPending ? "Applying…" : review.amount > 0n ? "Apply credit" : "Apply debit"}
        </Button>
      </DialogFooter>
    </div>
  );
}
