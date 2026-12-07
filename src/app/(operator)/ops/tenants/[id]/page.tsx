import type { Metadata } from "next";
import { TenantDetailView } from "@/features/ops/tenant-detail-view";

export const metadata: Metadata = { title: "Tenant" };

export default async function TenantPage({ params }: PageProps<"/ops/tenants/[id]">) {
  const { id } = await params;
  return <TenantDetailView id={id} />;
}
