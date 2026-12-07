"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { FormField } from "@/components/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ApiError } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import { MAX_REASON, reasonFormSchema, type ReasonValues } from "./schemas";

export const textareaClass =
  "border-input placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:border-destructive min-h-24 w-full rounded-lg border bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:ring-3";

interface ReasonDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  pending: boolean;
  error: unknown;
  onSubmit: (reason: string) => void;
}

/** Every operator action needs a reason; it is kept in the audit log. */
export function ReasonDialog(props: ReasonDialogProps) {
  const form = useForm<ReasonValues>({ resolver: zodResolver(reasonFormSchema), defaultValues: { reason: "" } });
  const { reset } = form;
  useEffect(() => {
    if (props.open) reset({ reason: "" });
  }, [props.open, reset]);

  const serverError = props.error instanceof ApiError ? props.error.message : props.error ? "Something went wrong. Please try again." : null;

  return (
    <Dialog open={props.open} onOpenChange={(o) => !props.pending && props.onOpenChange(o)}>
      <DialogContent>
        <form noValidate className="grid gap-4" onSubmit={form.handleSubmit((v) => props.onSubmit(v.reason.trim()))}>
          <DialogHeader>
            <DialogTitle>{props.title}</DialogTitle>
            <DialogDescription>{props.description}</DialogDescription>
          </DialogHeader>
          {serverError && (
            <Alert variant="destructive">
              <AlertDescription>{serverError}</AlertDescription>
            </Alert>
          )}
          <FormField
            id="ops-reason"
            label="Reason"
            hint="Kept in the audit log. Include a ticket or incident reference."
            error={form.formState.errors.reason?.message}
          >
            {(aria) => <textarea className={cn(textareaClass)} maxLength={MAX_REASON} {...aria} {...form.register("reason")} />}
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={props.pending} onClick={() => props.onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant={props.destructive ? "destructive" : "default"} disabled={props.pending}>
              {props.pending ? "Working…" : props.confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
