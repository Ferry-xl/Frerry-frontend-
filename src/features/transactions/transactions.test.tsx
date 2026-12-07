import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/mocks/db";
import { CONTRACTS } from "@/mocks/fixtures";
import { renderWithProviders } from "@/test/render";
import { TransactionDetailView } from "./transaction-detail-view";
import { TransactionsView } from "./transactions-view";

const router = { replace: vi.fn() };
let search = new URLSearchParams();
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/transactions",
  useSearchParams: () => search,
}));

const txs = () => db.tenants[0].transactions;

describe("TransactionsView", () => {
  beforeEach(() => {
    router.replace.mockClear();
    search = new URLSearchParams();
  });

  it("lists transactions with load more", async () => {
    renderWithProviders(<TransactionsView />);
    const table = await screen.findByRole("table");
    expect(within(table).getAllByRole("row")).toHaveLength(26);
    await userEvent.setup().click(screen.getByRole("button", { name: "Load more" }));
    expect(await screen.findByText("Showing 50 transactions")).toBeInTheDocument();
  });

  it("applies filters from the URL", async () => {
    search = new URLSearchParams({ status: "rejected" });
    renderWithProviders(<TransactionsView />);
    const table = await screen.findByRole("table");
    const statuses = within(table).getAllByText(/Rejected by policy/);
    expect(statuses.length).toBe(Math.min(25, txs().filter((t) => t.status === "rejected").length));
  });

  it("validates addresses before updating the URL", async () => {
    const user = userEvent.setup();
    renderWithProviders(<TransactionsView />);
    await user.type(await screen.findByLabelText("End user address"), CONTRACTS[0]);
    await user.click(screen.getByRole("button", { name: "Apply filters" }));
    expect(await screen.findByText(/Enter a valid Stellar account address/)).toBeInTheDocument();
    expect(screen.getByLabelText("End user address")).toHaveAttribute("aria-invalid", "true");
    expect(router.replace).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText("End user address"));
    await user.type(screen.getByLabelText("Contract ID"), CONTRACTS[1].toLowerCase());
    await user.click(screen.getByRole("button", { name: "Apply filters" }));
    expect(router.replace).toHaveBeenCalledWith(`/transactions?contractId=${CONTRACTS[1]}`, { scroll: false });
  });

  it("shows an empty state when nothing matches", async () => {
    search = new URLSearchParams({ hash: "0".repeat(64) });
    renderWithProviders(<TransactionsView />);
    expect(await screen.findByText("No transactions match these filters")).toBeInTheDocument();
  });
});

describe("TransactionDetailView", () => {
  it("shows hashes, fees, timeline and an explorer link for the fee bump", async () => {
    const tx = txs().find((t) => t.status === "confirmed" && t.contractId)!;
    renderWithProviders(<TransactionDetailView id={tx.id} />);
    expect(await screen.findByText(tx.innerHash)).toBeInTheDocument();
    expect(screen.getByText(tx.feeBumpHash!)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /View on Stellar Expert/ })).toHaveAttribute(
      "href",
      `https://stellar.expert/explorer/testnet/tx/${tx.feeBumpHash}`,
    );
    expect(screen.getByText("Confirmed in a ledger")).toBeInTheDocument();
    expect(screen.getByText(/Unused Soroban resource fees are refunded/)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/AAAA[A-Za-z0-9+/]{20,}/); // no base64 XDR
  });

  it("explains a policy rejection with no fee bump", async () => {
    const tx = txs().find((t) => t.status === "rejected")!;
    renderWithProviders(<TransactionDetailView id={tx.id} />);
    const timeline = await screen.findByRole("list");
    expect(within(timeline).getByText("Rejected by policy")).toBeInTheDocument();
    expect(within(timeline).getByText("Contract is not on the allow list.")).toBeInTheDocument();
    expect(screen.getByText("Not created")).toBeInTheDocument();
    expect(screen.getByText("Nothing charged")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /View on Stellar Expert/ })).not.toBeInTheDocument();
  });

  it("handles an unknown transaction", async () => {
    renderWithProviders(<TransactionDetailView id="tx_missing" />);
    expect(await screen.findByText("Transaction not found")).toBeInTheDocument();
  });
});
