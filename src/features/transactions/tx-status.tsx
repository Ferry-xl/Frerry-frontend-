import { StatusBadge, type Tone } from "@/components/status-badge";
import type { TxStatus } from "@/lib/api/types";

const MAP: Record<TxStatus, { tone: Tone; label: string }> = {
  pending: { tone: "warning", label: "Pending" },
  submitted: { tone: "progress", label: "Submitted" },
  confirmed: { tone: "good", label: "Confirmed" },
  failed: { tone: "critical", label: "Failed" },
  rejected: { tone: "neutral", label: "Rejected by policy" },
};

export function TxStatusBadge({ status }: { status: TxStatus }) {
  const { tone, label } = MAP[status];
  return <StatusBadge tone={tone}>{label}</StatusBadge>;
}
