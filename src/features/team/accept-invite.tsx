"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { FormField } from "@/components/form-field";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/api/client";
import { formatDateTime } from "@/lib/format-date";
import { useAcceptInvite, useInvitePreview } from "./api";
import { acceptInviteSchema, MIN_PASSWORD_LENGTH, roleLabel, type AcceptInviteValues } from "./schemas";

export function AcceptInvite({ token }: { token: string }) {
  const preview = useInvitePreview(token);

  if (preview.isPending) return <Skeleton className="h-72 w-full" role="status" aria-label="Loading invitation" />;
  if (preview.isError) {
    const message = preview.error instanceof ApiError ? preview.error.message : "Could not load this invitation. Please try again.";
    return (
      <div className="grid gap-4">
        <Alert variant="destructive">
          <AlertTitle>Invitation unavailable</AlertTitle>
          <AlertDescription>{message}</AlertDescription>
        </Alert>
        <Button asChild variant="outline">
          <Link href="/login">Go to sign in</Link>
        </Button>
      </div>
    );
  }

  const p = preview.data;
  return (
    <div className="grid gap-4">
      <p className="text-sm">
        {`${p.invitedBy} invited you to join `}
        <strong>{p.tenantName}</strong>
        {` as ${roleLabel(p.role).toLowerCase()}.`}
        <span className="text-muted-foreground block text-xs">{`This invitation expires ${formatDateTime(p.expiresAt)}.`}</span>
      </p>
      <AcceptForm token={token} email={p.email} />
    </div>
  );
}

function AcceptForm({ token, email }: { token: string; email: string }) {
  const router = useRouter();
  const accept = useAcceptInvite(token);
  const form = useForm<AcceptInviteValues>({ resolver: zodResolver(acceptInviteSchema), defaultValues: { name: "", password: "", confirm: "" } });
  const { setError } = form;
  const fieldErrors = accept.error instanceof ApiError ? accept.error.body.fields : undefined;

  useEffect(() => {
    if (fieldErrors?.name) setError("name", { message: fieldErrors.name });
    if (fieldErrors?.password) setError("password", { message: fieldErrors.password });
  }, [fieldErrors, setError]);

  const serverError =
    accept.error && !fieldErrors ? (accept.error instanceof ApiError ? accept.error.message : "Something went wrong. Please try again.") : null;
  const errors = form.formState.errors;

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={form.handleSubmit((v) =>
        accept.mutate(
          { name: v.name, password: v.password },
          {
            onSuccess: () => {
              router.replace("/");
              router.refresh();
            },
          },
        ),
      )}
    >
      {serverError && (
        <Alert variant="destructive">
          <AlertDescription>{serverError}</AlertDescription>
        </Alert>
      )}
      {/* Lets password managers save the right username. */}
      <FormField id="invite-email" label="Email">
        {(aria) => <Input {...aria} type="email" autoComplete="username" value={email} readOnly />}
      </FormField>
      <FormField id="invite-name" label="Your name" error={errors.name?.message}>
        {(aria) => <Input autoComplete="name" {...aria} {...form.register("name")} />}
      </FormField>
      <FormField
        id="invite-password"
        label="Password"
        hint={`At least ${MIN_PASSWORD_LENGTH} characters. A few random words work well.`}
        error={errors.password?.message}
      >
        {(aria) => <Input type="password" autoComplete="new-password" {...aria} {...form.register("password")} />}
      </FormField>
      <FormField id="invite-confirm" label="Confirm password" error={errors.confirm?.message}>
        {(aria) => <Input type="password" autoComplete="new-password" {...aria} {...form.register("confirm")} />}
      </FormField>
      <Button type="submit" disabled={accept.isPending || accept.isSuccess}>
        {accept.isPending ? "Creating account…" : "Join team"}
      </Button>
    </form>
  );
}
