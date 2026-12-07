import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { TotpSettings } from "@/features/auth/totp-settings";

export const metadata: Metadata = { title: "Security" };

export default function SecurityPage() {
  return (
    <>
      <PageHeader title="Security" description="Protect your Relay account." />
      <TotpSettings />
    </>
  );
}
