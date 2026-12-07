import type { Metadata } from "next";
import { OpsHomeView } from "@/features/ops/ops-home-view";

export const metadata: Metadata = { title: "Operator console" };

export default function OperatorHome() {
  return <OpsHomeView />;
}
