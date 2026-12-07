import type { Metadata } from "next";
import { ActivityView } from "@/features/settings/activity-view";

export const metadata: Metadata = { title: "Activity" };

export default function ActivityPage() {
  return <ActivityView />;
}
