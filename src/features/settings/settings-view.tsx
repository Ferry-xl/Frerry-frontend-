"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronRight, Info } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useForm, type UseFormReturn } from "react-hook-form";
import { toast } from "sonner";
import { FormField } from "@/components/form-field";
import { PageHeader } from "@/components/page-header";
import { ErrorState } from "@/components/query-state";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { hasRole, useSession } from "@/features/auth/session-context";
import { ApiError } from "@/lib/api/client";
import type { TenantSettings } from "@/lib/api/types";
import { formatDateTime } from "@/lib/format-date";
import { useSaveSettings, useTenantSettings } from "./api";
import { settingsFormSchema, toSettingsForm, toSettingsUpdate, type SettingsFormValues } from "./schema";

export function SettingsView() {
  const settings = useTenantSettings();
  return (
    <>
      <PageHeader title="Settings" description="Settings for your whole organisation. They apply to every team member." />
      {settings.isPending ? (
        <div className="grid gap-4" aria-busy="true" role="status" aria-label="Loading settings">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-56 w-full" />
        </div>
      ) : settings.isError ? (
        <ErrorState error={settings.error} onRetry={() => settings.refetch()} title="Could not load settings" />
      ) : (
        <SettingsForm settings={settings.data} />
      )}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>
            <h2>Your account</h2>
          </CardTitle>
          <CardDescription>Personal settings that only affect you.</CardDescription>
        </CardHeader>
        <CardContent>
          <Link href="/settings/security" className="hover:bg-muted flex items-center justify-between rounded-md border p-3 text-sm font-medium">
            Security and two-factor authentication
            <ChevronRight className="size-4" aria-hidden />
          </Link>
        </CardContent>
      </Card>
    </>
  );
}

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="grid gap-4">{children}</CardContent>
    </Card>
  );
}

function Toggle({
  form,
  name,
  label,
  hint,
}: {
  form: UseFormReturn<SettingsFormValues>;
  name: "lowBalanceEmail" | "failedWebhookEmail" | "weeklySummaryEmail";
  label: string;
  hint: string;
}) {
  const id = `setting-${name}`;
  return (
    <div className="flex items-start gap-3">
      <input id={id} type="checkbox" className="accent-primary mt-0.5 size-4 shrink-0" aria-describedby={`${id}-hint`} {...form.register(name)} />
      <div className="grid gap-0.5">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        <p id={`${id}-hint`} className="text-muted-foreground text-xs">
          {hint}
        </p>
      </div>
    </div>
  );
}

function SettingsForm({ settings }: { settings: TenantSettings }) {
  const session = useSession();
  const router = useRouter();
  const canEdit = hasRole(session, "owner");
  const save = useSaveSettings();
  const form = useForm<SettingsFormValues>({ resolver: zodResolver(settingsFormSchema), defaultValues: toSettingsForm(settings), mode: "onBlur" });
  const { reset } = form;
  const errors = form.formState.errors;

  useEffect(() => reset(toSettingsForm(settings)), [settings, reset]);

  const fieldErrors = save.error instanceof ApiError ? save.error.body.fields : undefined;

  function submit(values: SettingsFormValues) {
    const renamed = values.name.trim() !== settings.name;
    save.mutate(toSettingsUpdate(values), {
      onSuccess: () => {
        toast.success("Settings saved.");
        // The organisation name is shown in the header, which comes from the server session.
        if (renamed) router.refresh();
      },
    });
  }

  return (
    <form noValidate onSubmit={form.handleSubmit(submit)} className="grid gap-6">
      <p className="text-muted-foreground -mt-4 text-sm">{`Last changed ${formatDateTime(settings.updatedAt)}.`}</p>

      {!canEdit && (
        <Alert>
          <Info aria-hidden />
          <AlertDescription>Only owners can change organisation settings.</AlertDescription>
        </Alert>
      )}
      {save.error && (
        <Alert variant="destructive">
          <AlertTitle>Settings not saved</AlertTitle>
          <AlertDescription>
            {save.error instanceof ApiError ? save.error.message : "Something went wrong. Please try again."}
            {fieldErrors && (
              <ul className="mt-1 list-disc pl-5">
                {Object.entries(fieldErrors).map(([k, v]) => (
                  <li key={k}>{v}</li>
                ))}
              </ul>
            )}
          </AlertDescription>
        </Alert>
      )}

      <fieldset disabled={!canEdit} className="grid gap-6">
        <Section title="Organisation">
          <FormField id="settings-name" label="Organisation name" hint="Shown to your team in the dashboard and in emails." error={errors.name?.message}>
            {(aria) => <Input autoComplete="organization" className="max-w-sm" {...aria} {...form.register("name")} />}
          </FormField>
        </Section>

        <Section title="Alerts" description="Emails go to every owner and developer on the team.">
          <FormField
            id="settings-threshold"
            label="Low balance alert (XLM)"
            hint="Warn when your sponsorship budget falls below this amount. Use 0 to turn the warning off."
            error={errors.lowBalanceThreshold?.message}
          >
            {(aria) => <Input inputMode="decimal" className="max-w-48" {...aria} {...form.register("lowBalanceThreshold")} />}
          </FormField>
          <Toggle
            form={form}
            name="lowBalanceEmail"
            label="Email when the balance is low"
            hint="Sent once when the balance crosses the alert amount, then daily while it stays low."
          />
          <Toggle
            form={form}
            name="failedWebhookEmail"
            label="Email when webhook deliveries keep failing"
            hint="Sent when a delivery has used up all its retries."
          />
          <Toggle
            form={form}
            name="weeklySummaryEmail"
            label="Weekly summary email"
            hint="Spend, transaction counts and success rate for the past week, every Monday."
          />
        </Section>
      </fieldset>

      {canEdit && (
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Save settings"}
          </Button>
          <Button type="button" variant="outline" disabled={!form.formState.isDirty || save.isPending} onClick={() => reset(toSettingsForm(settings))}>
            Discard changes
          </Button>
        </div>
      )}
    </form>
  );
}
