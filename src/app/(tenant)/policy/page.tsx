import type { Metadata } from "next";
import { PolicyView } from "@/features/policy/policy-view";

export const metadata: Metadata = { title: "Policy" };

export default function PolicyPage() {
  return <PolicyView />;
}
