import type { Metadata } from "next";
import { TransactionDetailView } from "@/features/transactions/transaction-detail-view";

export const metadata: Metadata = { title: "Transaction" };

export default async function TransactionPage({ params }: PageProps<"/transactions/[id]">) {
  const { id } = await params;
  return <TransactionDetailView id={id} />;
}
