"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useId } from "react";
import { useForm, useWatch } from "react-hook-form";
import { CopyButton } from "@/components/copy-button";
import { FormField } from "@/components/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api/client";
import type { Invite, TeamRole } from "@/lib/api/types";
import { formatDateTime } from "@/lib/format-date";
import { inviteSchema, ROLE_OPTIONS, roleLabel, type InviteValues } from "./schemas";

/** Radio list of roles with what each can do. */
export function RolePicker({ value, onChange, name, error }: { value: TeamRole | undefined; onChange: (r: TeamRole) => void; name: string; error?: string }) {
  const errorId = useId();
  return (
    <fieldset className="grid gap-2" aria-describedby={error ? errorId : undefined}>
      <legend className="mb-1 text-sm font-medium">Role</legend>
      {ROLE_OPTIONS.map((o) => (
        <label key={o.value} className="has-[:checked]:border-primary flex cursor-pointer items-start gap-3 rounded-md border p-3 text-sm">
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={value === o.value}
            onChange={() => onChange(o.value)}
            className="accent-primary mt-0.5 size-4 shrink-0"
          />
          <span className="grid gap-0.5">
            <span className="font-medium">{o.label}</span>
            <span className="text-muted-foreground text-xs">{o.description}</span>
          </span>
        </label>
      ))}
      {error && (
        <p id={errorId} className="text-destructive text-xs">
          {error}
        </p>
      )}
    </fieldset>
  );
}

interface InviteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pending: boolean;
  error: unknown;
  onSubmit: (values: InviteValues) => void;
}

export function InviteDialog(props: InviteDialogProps) {
  const form = useForm<InviteValues>({ resolver: zodResolver(inviteSchema), defaultValues: { email: "", role: "developer" } });
  const { reset, setError } = form;

  useEffect(() => {
    if (props.open) reset({ email: "", role: "developer" });
  }, [props.open, reset]);

  // Show server field errors (e.g. "already on your team") next to the field.
  const fieldErrors = props.error instanceof ApiError ? props.error.body.fields : undefined;
  useEffect(() => {
    if (fieldErrors?.email) setError("email", { message: fieldErrors.email });
  }, [fieldErrors, setError]);

  const serverError = fieldErrors?.email
    ? null
    : props.error instanceof ApiError
      ? props.error.message
      : props.error
        ? "Something went wrong. Please try again."
        : null;
  const role = useWatch({ control: form.control, name: "role" });

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent>
        <form noValidate className="grid gap-4" onSubmit={form.handleSubmit(props.onSubmit)}>
          <DialogHeader>
            <DialogTitle>Invite a team member</DialogTitle>
            <DialogDescription>We email them a link to set up their account. The link works for 7 days.</DialogDescription>
          </DialogHeader>
          {serverError && (
            <Alert variant="destructive">
              <AlertDescription>{serverError}</AlertDescription>
            </Alert>
          )}
          <FormField id="invite-email" label="Email" error={form.formState.errors.email?.message}>
            {(aria) => <Input type="email" autoComplete="off" {...aria} {...form.register("email")} />}
          </FormField>
          <RolePicker
            name="invite-role"
            value={role}
            onChange={(r) => form.setValue("role", r, { shouldValidate: true })}
            error={form.formState.errors.role?.message}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => props.onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={props.pending}>
              {props.pending ? "Sending…" : "Send invitation"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Shown once after creating or resending an invite. The link is not retrievable later. */
export function InviteLinkDialog({ sent, onClose }: { sent: { invite: Invite; link: string } | null; onClose: () => void }) {
  return (
    <Dialog open={sent !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invitation sent</DialogTitle>
          <DialogDescription>
            {sent &&
              `We emailed ${sent.invite.email}. They join as ${roleLabel(sent.invite.role).toLowerCase()} once they set a password. The link expires ${formatDateTime(sent.invite.expiresAt)}.`}
          </DialogDescription>
        </DialogHeader>
        {sent && (
          <div className="grid gap-1.5">
            <label htmlFor="invite-link" className="text-sm font-medium">
              Invitation link
            </label>
            <div className="flex gap-2">
              <Input id="invite-link" readOnly value={sent.link} className="font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
              <CopyButton value={sent.link} label="invitation link" />
            </div>
            <p className="text-muted-foreground text-xs">
              If the email does not arrive, share this link directly with them. Anyone with the link can join your team, so only send it to them. You will not
              see it again; resend the invitation to get a new one.
            </p>
          </div>
        )}
        <DialogFooter>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
