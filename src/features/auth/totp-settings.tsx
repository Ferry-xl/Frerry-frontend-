"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { CopyButton } from "@/components/copy-button";
import { FormField } from "@/components/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api/client";
import type { TotpSetupResponse } from "@/lib/api/types";
import { useTotpConfirm, useTotpDisable, useTotpSetup } from "./api";
import { totpSchema, type TotpValues } from "./schemas";
import { useSession } from "./session-context";

function CodeForm(props: { submitLabel: string; pending: boolean; error: unknown; onSubmit: (code: string) => void; variant?: "default" | "destructive" }) {
  const form = useForm<TotpValues>({ resolver: zodResolver(totpSchema), defaultValues: { code: "" } });
  const serverError = props.error instanceof ApiError ? props.error.message : props.error ? "Something went wrong. Please try again." : undefined;
  return (
    <form noValidate className="grid max-w-xs gap-3" onSubmit={form.handleSubmit((v) => props.onSubmit(v.code))}>
      <FormField id="totp-code" label="6-digit code" error={form.formState.errors.code?.message ?? serverError}>
        {(aria) => (
          <Input inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="font-mono tracking-widest" {...aria} {...form.register("code")} />
        )}
      </FormField>
      <Button type="submit" variant={props.variant} disabled={props.pending}>
        {props.submitLabel}
      </Button>
    </form>
  );
}

export function TotpSettings() {
  const session = useSession();
  const router = useRouter();
  const [setup, setSetup] = useState<TotpSetupResponse | null>(null);
  const [disabling, setDisabling] = useState(false);
  const start = useTotpSetup();
  const confirm = useTotpConfirm();
  const disable = useTotpDisable();
  const enabled = session.user.totpEnabled;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <h2>Two-factor authentication</h2>
          <Badge variant={enabled ? "default" : "secondary"}>{enabled ? "On" : "Off"}</Badge>
        </CardTitle>
        <CardDescription>Ask for a code from an authenticator app each time you sign in.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {enabled && !disabling && (
          <Button variant="outline" className="w-fit" onClick={() => setDisabling(true)}>
            Turn off two-factor authentication
          </Button>
        )}
        {enabled && disabling && (
          <>
            <p className="text-sm">Enter a current code to confirm. Your account will be less secure without it.</p>
            <CodeForm
              submitLabel="Turn off"
              variant="destructive"
              pending={disable.isPending}
              error={disable.error}
              onSubmit={(code) =>
                disable.mutate(code, {
                  onSuccess: () => {
                    toast.success("Two-factor authentication is off.");
                    setDisabling(false);
                    router.refresh();
                  },
                })
              }
            />
          </>
        )}

        {!enabled && !setup && (
          <>
            {start.error && (
              <Alert variant="destructive">
                <AlertDescription>{start.error instanceof ApiError ? start.error.message : "Could not start set-up."}</AlertDescription>
              </Alert>
            )}
            <Button className="w-fit" disabled={start.isPending} onClick={() => start.mutate(undefined, { onSuccess: setSetup })}>
              Set up two-factor authentication
            </Button>
          </>
        )}

        {!enabled && setup && (
          <ol className="grid list-decimal gap-4 pl-5 text-sm">
            <li className="grid gap-3">
              <span>Scan this QR code with your authenticator app.</span>
              <div role="img" aria-label="QR code for your authenticator app" className="w-fit rounded-md bg-white p-3">
                <QRCodeSVG value={setup.otpauthUrl} size={160} aria-hidden />
              </div>
              <div className="grid gap-1">
                <span className="text-muted-foreground text-xs">Or enter this key manually:</span>
                <div className="flex items-center gap-2">
                  <code className="bg-muted rounded px-2 py-1 font-mono text-xs break-all">{setup.secret}</code>
                  <CopyButton value={setup.secret} label="setup key" />
                </div>
              </div>
            </li>
            <li className="grid gap-3">
              <span>Enter the code your app shows.</span>
              <CodeForm
                submitLabel="Turn on"
                pending={confirm.isPending}
                error={confirm.error}
                onSubmit={(code) =>
                  confirm.mutate(code, {
                    onSuccess: () => {
                      toast.success("Two-factor authentication is on.");
                      setSetup(null);
                      router.refresh();
                    },
                  })
                }
              />
            </li>
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
