import type { Metadata } from "next";
import { KeysView } from "@/features/keys/keys-view";

export const metadata: Metadata = { title: "API keys" };

export default function KeysPage() {
  return <KeysView />;
}
