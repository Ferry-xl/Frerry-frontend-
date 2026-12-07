import { Ban, CheckCircle2, Clock, Loader2, XCircle, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type Tone = "good" | "warning" | "critical" | "neutral" | "progress";

const TONE: Record<Tone, { icon: LucideIcon; className: string }> = {
  good: { icon: CheckCircle2, className: "border-emerald-600/30 text-emerald-800 dark:text-emerald-300" },
  warning: { icon: Clock, className: "border-amber-600/40 text-amber-800 dark:text-amber-300" },
  critical: { icon: XCircle, className: "border-destructive/40 text-destructive" },
  neutral: { icon: Ban, className: "border-border text-muted-foreground" },
  progress: { icon: Loader2, className: "border-sky-600/30 text-sky-800 dark:text-sky-300" },
};

/** Icon plus text so status never relies on colour alone. */
export function StatusBadge({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  const { icon: Icon, className } = TONE[tone];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap", className)}>
      <Icon className="size-3.5" aria-hidden />
      {children}
    </span>
  );
}
