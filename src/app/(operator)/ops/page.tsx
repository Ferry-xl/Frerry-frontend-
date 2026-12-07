import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/query-state";

export const metadata: Metadata = { title: "Operator console" };

export default function OperatorHome() {
  return (
    <>
      <PageHeader title="Operator console" description="Manage tenants, budgets and sponsor accounts." />
      <EmptyState title="Operator pages are coming soon" description="Tenants, budget adjustments, sponsor accounts and the audit log arrive in phase (e)." />
    </>
  );
}
