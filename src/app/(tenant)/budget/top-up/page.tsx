import type { Metadata } from "next";
import { TopUpView } from "@/features/budget/top-up-view";

export const metadata: Metadata = { title: "Top up" };

export default function TopUpPage() {
  return <TopUpView />;
}
