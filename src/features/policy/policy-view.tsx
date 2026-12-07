"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Info, Plus, X } from "lucide-react";
import { useEffect, useId, useState, type ReactNode } from "react";
import { useFieldArray, useForm, type UseFormReturn } from "react-hook-form";
import { toast } from "sonner";
import { FormField } from "@/components/form-field";
import { PageHeader } from "@/components/page-header";
import { ErrorState } from "@/components/query-state";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import { hasRole, useSession } from "@/features/auth/session-context";
import { ApiError } from "@/lib/api/client";
import type { Policy, PolicyUpdate } from "@/lib/api/types";
import { formatDateTime } from "@/lib/format-date";
import { parseXlm } from "@/lib/stellar/format";
import { contractIdSchema } from "@/lib/stellar/validate";
import { usePolicy, useSavePolicy } from "./api";
import { CLASSIC_OPERATIONS, SOROBAN_OPERATIONS, type OperationOption } from "./operations";
import { diffPolicy, policyFormSchema, toFormValues, toUpdate, type PolicyChange, type PolicyFormValues } from "./schema";

/** RHF returns checkbox groups as arrays, but guard against a lone string or false. */
const asArray = (v: unknown): string[] => (Array.isArray(v) ? v : typeof v === "string" ? [v] : []);

/** Soroban fees include resource fees; below this a max fee will reject most contract calls. */
const SOROBAN_FEE_HINT_STROOPS = 100_000n; // 0.01 XLM

export function PolicyView() {
  const policy = usePolicy();
  return (
    <>
      <PageHeader title="Policy" description="Control which transactions Relay sponsors for your app, and how much it may spend." />
      {policy.isPending ? (
        <div className="grid gap-4" aria-busy="true" role="status" aria-label="Loading policy">
          <Skeleton className="h-48 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : policy.isError ? (
        <ErrorState error={policy.error} onRetry={() => policy.refetch()} title="Could not load your policy" />
      ) : (
        <PolicyForm policy={policy.data} onReload={() => policy.refetch()} />
      )}
    </>
  );
}

function PolicyForm({ policy, onReload }: { policy: Policy; onReload: () => Promise<unknown> }) {
  const session = useSession();
  const canEdit = hasRole(session, "owner");
  const save = useSavePolicy();
  const form = useForm<PolicyFormValues>({ resolver: zodResolver(policyFormSchema), defaultValues: toFormValues(policy), mode: "onBlur" });
  const [pending, setPending] = useState<{ update: PolicyUpdate; changes: PolicyChange[] } | null>(null);
  const { reset } = form;

  // Reset the form whenever a new server version arrives.
  useEffect(() => reset(toFormValues(policy)), [policy, reset]);

  const conflict = save.error instanceof ApiError && save.error.status === 409;
  const fieldErrors = save.error instanceof ApiError ? save.error.body.fields : undefined;

  function review(values: PolicyFormValues) {
    save.reset();
    const update = toUpdate(values, policy.version);
    const changes = diffPolicy(policy, update);
    if (changes.length === 0) {
      toast.info("There are no changes to save.");
      return;
    }
    setPending({ update, changes });
  }

  function confirm() {
    if (!pending) return;
    save.mutate(pending.update, {
      onSuccess: () => toast.success("Policy saved. Relay applies it to new transactions straight away."),
      onSettled: () => setPending(null),
    });
  }

  return (
    <form noValidate onSubmit={form.handleSubmit(review)} className="grid gap-6 pb-24" aria-describedby="policy-meta">
      <p id="policy-meta" className="text-muted-foreground -mt-4 text-sm">
        {`Version ${policy.version}, last changed ${formatDateTime(policy.updatedAt)} by ${policy.updatedBy}.`}
      </p>

      {!canEdit && (
        <Alert>
          <Info aria-hidden />
          <AlertDescription>Only owners can change the policy. You can view the current settings.</AlertDescription>
        </Alert>
      )}

      {conflict && (
        <Alert variant="destructive">
          <AlertTitle>Policy changed by someone else</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>{(save.error as ApiError).message} Your edits will be discarded.</span>
            <Button type="button" size="sm" variant="outline" onClick={() => onReload().then(() => save.reset())}>
              Load latest policy
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {save.error && !conflict && (
        <Alert variant="destructive">
          <AlertTitle>Policy not saved</AlertTitle>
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
        <OperationsCard form={form} />
        <ContractsCard form={form} canEdit={canEdit} />
        <SpendCard form={form} />
        <PerUserCard form={form} />
        <RateLimitCard form={form} />
      </fieldset>

      {canEdit && (
        <div className="bg-background/95 sticky bottom-0 -mx-4 flex flex-wrap items-center gap-3 border-t px-4 py-3 backdrop-blur md:-mx-6 md:px-6">
          <Button type="submit">Review changes</Button>
          <Button type="button" variant="outline" disabled={!form.formState.isDirty} onClick={() => reset(toFormValues(policy))}>
            Discard changes
          </Button>
          {form.formState.isDirty && <span className="text-muted-foreground text-sm">You have unsaved changes.</span>}
        </div>
      )}

      <AlertDialog open={pending !== null} onOpenChange={(o) => !o && !save.isPending && setPending(null)}>
        <AlertDialogContent className="sm:max-w-xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Save policy changes?</AlertDialogTitle>
            <AlertDialogDescription>New transactions are checked against the updated policy as soon as you save.</AlertDialogDescription>
          </AlertDialogHeader>
          <div className="max-h-80 overflow-auto rounded-md border">
            <table className="w-full text-sm">
              <caption className="sr-only">Changes</caption>
              <thead className="bg-muted/60">
                <tr>
                  <th scope="col" className="px-3 py-2 text-left font-medium">
                    Setting
                  </th>
                  <th scope="col" className="px-3 py-2 text-left font-medium">
                    Before
                  </th>
                  <th scope="col" className="px-3 py-2 text-left font-medium">
                    After
                  </th>
                </tr>
              </thead>
              <tbody>
                {pending?.changes.map((c, i) => (
                  <tr key={i} className="border-t align-top">
                    <th scope="row" className="px-3 py-2 text-left font-normal">
                      {c.label}
                    </th>
                    <td className="text-muted-foreground px-3 py-2 break-all">{c.before}</td>
                    <td className="px-3 py-2 font-medium break-all">{c.after}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={save.isPending}>Keep editing</AlertDialogCancel>
            <AlertDialogAction
              disabled={save.isPending}
              onClick={(e) => {
                e.preventDefault();
                confirm();
              }}
            >
              {save.isPending ? "Saving…" : "Save policy"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}

type FormProps = { form: UseFormReturn<PolicyFormValues> };

function Section({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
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

function OperationGroup({ form, legend, hint, options }: FormProps & { legend: string; hint?: string; options: OperationOption[] }) {
  const hintId = useId();
  return (
    <fieldset className="grid gap-2" aria-describedby={hint ? hintId : undefined}>
      <legend className="mb-1 text-sm font-medium">{legend}</legend>
      {hint && (
        <p id={hintId} className="text-muted-foreground -mt-1 mb-1 text-xs">
          {hint}
        </p>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map((o) => (
          <label key={o.value} className="flex items-start gap-2 text-sm">
            <input type="checkbox" value={o.value} className="accent-primary mt-0.5 size-4 shrink-0" {...form.register("allowedOperations")} />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function OperationsCard({ form }: FormProps) {
  const error = form.formState.errors.allowedOperations?.message;
  return (
    <Section title="Allowed operation types" description="Relay rejects any transaction containing an operation that is not ticked.">
      <OperationGroup
        form={form}
        legend="Soroban"
        hint="A Soroban transaction contains exactly one of these and no classic operations. Contract calls must also be on the allow list below."
        options={SOROBAN_OPERATIONS}
      />
      <OperationGroup form={form} legend="Classic" options={CLASSIC_OPERATIONS} />
      {error && (
        <p role="alert" className="text-destructive text-xs">
          {error}
        </p>
      )}
    </Section>
  );
}

function ContractsCard({ form, canEdit }: FormProps & { canEdit: boolean }) {
  const { fields, append, remove } = useFieldArray({ control: form.control, name: "allowedContracts" });
  const [draft, setDraft] = useState("");
  const [draftError, setDraftError] = useState<string | null>(null);
  const invokeAllowed = asArray(form.watch("allowedOperations")).includes("invoke_host_function");
  const listError = form.formState.errors.allowedContracts?.message ?? form.formState.errors.allowedContracts?.root?.message;

  function add() {
    const parsed = contractIdSchema.safeParse(draft);
    if (!parsed.success) return setDraftError(parsed.error.issues[0].message);
    if (fields.some((f) => f.value === parsed.data)) return setDraftError("This contract is already on the list.");
    append({ value: parsed.data });
    setDraft("");
    setDraftError(null);
    void form.trigger("allowedContracts");
  }

  return (
    <Section
      title="Allowed Soroban contracts"
      description={
        invokeAllowed
          ? "Relay only sponsors contract calls whose top-level contract is on this list."
          : "Not used while contract invocation (invoke_host_function) is not allowed."
      }
    >
      {fields.length === 0 ? (
        <p className="text-muted-foreground text-sm">No contracts allowed.</p>
      ) : (
        <ul className="grid gap-2" aria-label="Allowed contracts">
          {fields.map((f, i) => (
            <li key={f.id} className="bg-muted/50 flex items-center gap-2 rounded-md border px-3 py-1.5">
              <code className="min-w-0 flex-1 font-mono text-xs break-all">{f.value}</code>
              {canEdit && (
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove contract ${f.value}`} onClick={() => remove(i)}>
                  <X aria-hidden />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {listError && (
        <p role="alert" className="text-destructive text-xs">
          {listError}
        </p>
      )}
      {canEdit && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
          <div className="flex-1">
            <FormField id="new-contract" label="Add a contract ID" error={draftError ?? undefined}>
              {(aria) => (
                <Input
                  placeholder="C…"
                  autoComplete="off"
                  spellCheck={false}
                  className="font-mono"
                  value={draft}
                  onChange={(e) => {
                    setDraft(e.target.value);
                    setDraftError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      add();
                    }
                  }}
                  {...aria}
                />
              )}
            </FormField>
          </div>
          <Button type="button" variant="outline" className="sm:mt-6" onClick={add}>
            <Plus aria-hidden /> Add contract
          </Button>
        </div>
      )}
    </Section>
  );
}

function XlmInput({ form, name, label, hint, optional }: FormProps & { name: keyof PolicyFormValues; label: string; hint?: string; optional?: boolean }) {
  const error = form.formState.errors[name]?.message as string | undefined;
  return (
    <FormField id={name} label={label} hint={hint ?? (optional ? "In XLM. Leave empty for no limit." : "In XLM.")} error={error}>
      {(aria) => (
        <div className="relative">
          <Input inputMode="decimal" autoComplete="off" className="pr-12 font-mono" {...aria} {...form.register(name)} />
          <span aria-hidden className="text-muted-foreground pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs">
            XLM
          </span>
        </div>
      )}
    </FormField>
  );
}

function IntInput({ form, name, label, hint }: FormProps & { name: keyof PolicyFormValues; label: string; hint: string }) {
  const error = form.formState.errors[name]?.message as string | undefined;
  return (
    <FormField id={name} label={label} hint={hint} error={error}>
      {(aria) => <Input inputMode="numeric" autoComplete="off" className="font-mono" {...aria} {...form.register(name)} />}
    </FormField>
  );
}

function SpendCard({ form }: FormProps) {
  const ops = asArray(form.watch("allowedOperations"));
  const maxFee = parseXlm(form.watch("maxFeePerTx") ?? "");
  const lowForSoroban = ops.includes("invoke_host_function") && maxFee !== null && maxFee < SOROBAN_FEE_HINT_STROOPS;
  return (
    <Section title="Fees and spend">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <XlmInput
            form={form}
            name="maxFeePerTx"
            label="Maximum fee per transaction"
            hint="In XLM. The most Relay will pay for one fee bump, including Soroban resource fees."
          />
          {lowForSoroban && (
            <p className="text-warning-foreground bg-warning rounded-md px-2 py-1 text-xs">
              Soroban transactions include resource fees and usually cost more than 0.01 XLM. Many contract calls will be rejected at this level.
            </p>
          )}
        </div>
        <XlmInput form={form} name="dailySpendCap" label="Daily spend cap" optional hint="In XLM per UTC day, across all end users. Leave empty for no cap." />
      </div>
    </Section>
  );
}

function PerUserCard({ form }: FormProps) {
  return (
    <Section title="Per end user limits" description="Applied to each end user account, per UTC day.">
      <div className="grid gap-4 sm:grid-cols-2">
        <XlmInput form={form} name="perUserDailySpend" label="Daily spend per end user" optional />
        <IntInput form={form} name="perUserDailyTransactions" label="Daily transactions per end user" hint="Leave empty for no limit." />
      </div>
    </Section>
  );
}

function RateLimitCard({ form }: FormProps) {
  return (
    <Section title="Rate limits" description="Requests over the limit receive HTTP 429 and are not sponsored.">
      <div className="grid gap-4 sm:grid-cols-2">
        <IntInput form={form} name="tenantPerMinute" label="Requests per minute (all users)" hint="Required." />
        <IntInput form={form} name="endUserPerMinute" label="Requests per minute per end user" hint="Leave empty for no limit." />
      </div>
    </Section>
  );
}
