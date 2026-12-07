"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { FormField } from "@/components/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useHydrated } from "@/hooks/use-hydrated";
import { ApiError } from "@/lib/api/client";
import type { LoginResponse } from "@/lib/api/types";
import { landingPath, useLogin, useLoginTotp } from "./api";
import { loginSchema, safeNextPath, totpSchema, type LoginValues, type TotpValues } from "./schemas";

function errorMessage(err: unknown): string | null {
  if (!err) return null;
  return err instanceof ApiError ? err.message : "Something went wrong. Please try again.";
}

export function LoginForm() {
  const router = useRouter();
  const next = safeNextPath(useSearchParams().get("next"));
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const login = useLogin();

  function onResult(res: LoginResponse) {
    if (res.status === "totp_required") {
      setChallengeId(res.challengeId);
      return;
    }
    router.replace(landingPath(res.session, next));
    router.refresh();
  }

  if (challengeId) {
    return (
      <TotpStep
        challengeId={challengeId}
        onDone={onResult}
        onRestart={() => {
          login.reset();
          setChallengeId(null);
        }}
      />
    );
  }

  return <PasswordStep pending={login.isPending} error={errorMessage(login.error)} onSubmit={(v) => login.mutate(v, { onSuccess: onResult })} />;
}

function PasswordStep(props: { pending: boolean; error: string | null; onSubmit: (v: LoginValues) => void }) {
  const form = useForm<LoginValues>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });
  const { errors } = form.formState;
  // Block submits until hydrated; method="post" keeps credentials out of the URL regardless.
  const hydrated = useHydrated();
  return (
    <form className="grid gap-4" method="post" noValidate onSubmit={form.handleSubmit(props.onSubmit)}>
      {props.error && (
        <Alert variant="destructive">
          <AlertDescription>{props.error}</AlertDescription>
        </Alert>
      )}
      <FormField id="email" label="Email" error={errors.email?.message}>
        {(aria) => <Input type="email" autoComplete="username" {...aria} {...form.register("email")} />}
      </FormField>
      <FormField id="password" label="Password" error={errors.password?.message}>
        {(aria) => <Input type="password" autoComplete="current-password" {...aria} {...form.register("password")} />}
      </FormField>
      <Button type="submit" size="lg" disabled={!hydrated || props.pending}>
        {props.pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}

function TotpStep(props: { challengeId: string; onDone: (r: LoginResponse) => void; onRestart: () => void }) {
  const verify = useLoginTotp();
  const form = useForm<TotpValues>({ resolver: zodResolver(totpSchema), defaultValues: { code: "" } });
  const { errors } = form.formState;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const expired = verify.error instanceof ApiError && verify.error.body.code === "challenge_expired";

  // Move focus so screen reader users hear the new step.
  useEffect(() => headingRef.current?.focus(), []);

  return (
    <form
      className="grid gap-4"
      method="post"
      noValidate
      onSubmit={form.handleSubmit((v) => verify.mutate({ challengeId: props.challengeId, code: v.code }, { onSuccess: props.onDone }))}
    >
      <h2 ref={headingRef} tabIndex={-1} className="text-lg font-medium outline-none">
        Two-factor authentication
      </h2>
      {verify.error && (
        <Alert variant="destructive">
          <AlertDescription>{errorMessage(verify.error)}</AlertDescription>
        </Alert>
      )}
      <FormField id="code" label="Authentication code" hint="Open your authenticator app and enter the 6-digit code." error={errors.code?.message}>
        {(aria) => (
          <Input inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="font-mono tracking-widest" {...aria} {...form.register("code")} />
        )}
      </FormField>
      <Button type="submit" size="lg" disabled={verify.isPending || expired}>
        {verify.isPending ? "Verifying…" : "Verify"}
      </Button>
      <Button type="button" variant="link" onClick={props.onRestart}>
        Use a different account
      </Button>
    </form>
  );
}
