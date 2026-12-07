"use client";

import { TriangleAlert } from "lucide-react";
import { useState } from "react";
import { CopyButton } from "@/components/copy-button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface Props {
  title: string;
  /** The secret, or null when closed. Held only in memory, never persisted. */
  secret: string | null;
  label: string;
  onClose: () => void;
}

/** Shows a secret exactly once. Closing requires confirming it was saved. */
export function OneTimeSecretDialog({ title, secret, label, onClose }: Props) {
  const [saved, setSaved] = useState(false);

  function close() {
    setSaved(false);
    onClose();
  }

  return (
    <Dialog open={secret !== null} onOpenChange={(open) => !open && saved && close()}>
      <DialogContent showCloseButton={false} onEscapeKeyDown={(e) => !saved && e.preventDefault()} onPointerDownOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Copy this {label} now and store it somewhere safe, such as a secrets manager.</DialogDescription>
        </DialogHeader>
        <Alert variant="warning">
          <TriangleAlert aria-hidden />
          <AlertDescription>You will not be able to see it again. If you lose it, rotate the key.</AlertDescription>
        </Alert>
        {secret && (
          <div className="bg-muted flex items-center gap-2 rounded-md p-2">
            <code className="min-w-0 flex-1 font-mono text-xs break-all" data-testid="one-time-secret">
              {secret}
            </code>
            <CopyButton value={secret} label={label} />
          </div>
        )}
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4" checked={saved} onChange={(e) => setSaved(e.target.checked)} />I have saved this {label}
        </label>
        <DialogFooter>
          <Button onClick={close} disabled={!saved}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
