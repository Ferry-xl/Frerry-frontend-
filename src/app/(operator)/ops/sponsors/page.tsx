import type { Metadata } from "next";
import { SponsorsView } from "@/features/ops/sponsors-view";

export const metadata: Metadata = { title: "Sponsor accounts" };

export default function SponsorsPage() {
  return <SponsorsView />;
}
