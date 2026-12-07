"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EMPTY_FILTERS, filterFormSchema, TX_STATUSES, type FilterFormValues } from "./filters";

const ALL = "all";

export function FilterForm({ values, onApply }: { values: FilterFormValues; onApply: (v: FilterFormValues) => void }) {
  const form = useForm<FilterFormValues>({ resolver: zodResolver(filterFormSchema), defaultValues: values });
  const { errors } = form.formState;
  const { reset } = form;

  // Keep the form in step with the URL (back/forward navigation).
  useEffect(() => reset(values), [values, reset]);

  return (
    <form
      role="search"
      aria-label="Filter transactions"
      noValidate
      className="bg-card grid gap-4 rounded-lg border p-4 sm:grid-cols-2 lg:grid-cols-3"
      onSubmit={form.handleSubmit(onApply)}
    >
      <div className="grid gap-1.5">
        <span id="status-label" className="text-sm font-medium">
          Status
        </span>
        <Controller
          control={form.control}
          name="status"
          render={({ field }) => (
            <Select value={field.value || ALL} onValueChange={(v) => field.onChange(v === ALL ? "" : v)}>
              <SelectTrigger aria-labelledby="status-label" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All statuses</SelectItem>
                {TX_STATUSES.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </div>
      <FormField id="from" label="From (UTC)" error={errors.from?.message}>
        {(aria) => <Input type="date" {...aria} {...form.register("from")} />}
      </FormField>
      <FormField id="to" label="To (UTC)" error={errors.to?.message}>
        {(aria) => <Input type="date" {...aria} {...form.register("to")} />}
      </FormField>
      <FormField id="endUser" label="End user address" error={errors.endUser?.message}>
        {(aria) => <Input placeholder="G…" autoComplete="off" spellCheck={false} className="font-mono" {...aria} {...form.register("endUser")} />}
      </FormField>
      <FormField id="contractId" label="Contract ID" error={errors.contractId?.message}>
        {(aria) => <Input placeholder="C…" autoComplete="off" spellCheck={false} className="font-mono" {...aria} {...form.register("contractId")} />}
      </FormField>
      <FormField id="hash" label="Transaction hash" hint="Inner or fee bump hash." error={errors.hash?.message}>
        {(aria) => <Input autoComplete="off" spellCheck={false} className="font-mono" {...aria} {...form.register("hash")} />}
      </FormField>
      <div className="flex gap-2 sm:col-span-2 lg:col-span-3">
        <Button type="submit">Apply filters</Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            reset(EMPTY_FILTERS);
            onApply(EMPTY_FILTERS);
          }}
        >
          Clear
        </Button>
      </div>
    </form>
  );
}
