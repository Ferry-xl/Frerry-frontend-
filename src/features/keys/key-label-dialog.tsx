"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { FormField } from "@/components/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api/client";

export const keyLabelSchema = z.object({
  label: z.string().trim().min(1, "Enter a label.").max(64, "Use 64 characters or fewer."),
});
type Values = z.infer<typeof keyLabelSchema>;

interface Props {
  open: boolean;
  title: string;
  description: string;
  submitLabel: string;
  initialLabel?: string;
  pending: boolean;
  error: unknown;
  onSubmit: (label: string) => void;
  onOpenChange: (open: boolean) => void;
}

export function KeyLabelDialog(props: Props) {
  const form = useForm<Values>({ resolver: zodResolver(keyLabelSchema), defaultValues: { label: props.initialLabel ?? "" } });
  const { reset } = form;

  useEffect(() => {
    if (props.open) reset({ label: props.initialLabel ?? "" });
  }, [props.open, props.initialLabel, reset]);

  const serverError = props.error instanceof ApiError ? props.error.message : props.error ? "Something went wrong. Please try again." : null;

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent>
        <form noValidate className="grid gap-4" onSubmit={form.handleSubmit((v) => props.onSubmit(v.label))}>
          <DialogHeader>
            <DialogTitle>{props.title}</DialogTitle>
            <DialogDescription>{props.description}</DialogDescription>
          </DialogHeader>
          {serverError && (
            <Alert variant="destructive">
              <AlertDescription>{serverError}</AlertDescription>
            </Alert>
          )}
          <FormField id="key-label" label="Label" hint="For example, the service or environment that uses it." error={form.formState.errors.label?.message}>
            {(aria) => <Input autoComplete="off" {...aria} {...form.register("label")} />}
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => props.onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={props.pending}>
              {props.submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
