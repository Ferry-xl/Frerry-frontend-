import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { db } from "@/mocks/db";
import { DEPOSIT_ADDRESS, USDC_ISSUER_TESTNET } from "@/mocks/fixtures";
import { renderWithProviders } from "@/test/render";
import { BudgetView } from "./budget-view";
import { TopUpView } from "./top-up-view";

describe("BudgetView", () => {
  it("shows the balance and top-up history", async () => {
    renderWithProviders(<BudgetView />);
    expect(await screen.findByText("1,234.5000000 XLM")).toBeInTheDocument();
    expect(screen.getByText("Low")).toBeInTheDocument();
    const table = await screen.findByRole("table");
    expect(within(table).getByText("Goodwill credit after incident on 3 Nov")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Top up" })).toHaveAttribute("href", "/budget/top-up");
  });

  it("shows an empty history", async () => {
    db.tenants[0].ledger = [];
    renderWithProviders(<BudgetView />);
    expect(await screen.findByText("No top-ups yet")).toBeInTheDocument();
  });
});

describe("TopUpView", () => {
  it("shows the deposit address, memo and a QR code", async () => {
    renderWithProviders(<TopUpView />);
    expect(await screen.findByText(DEPOSIT_ADDRESS)).toBeInTheDocument();
    expect(screen.getByText("4815162342")).toBeInTheDocument();
    expect(screen.getByText("Always include the memo")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /QR code to pay XLM/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy memo" })).toBeInTheDocument();
  });

  it("shows the issuer and conversion note for USDC", async () => {
    const user = userEvent.setup();
    renderWithProviders(<TopUpView />);
    await user.click(await screen.findByRole("button", { name: "USDC" }));
    expect(screen.getByRole("button", { name: "USDC" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText(USDC_ISSUER_TESTNET)).toBeInTheDocument();
    expect(screen.getByText(/converted to XLM at the market rate/)).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /QR code to pay USDC/ })).toBeInTheDocument();
  });

  it("lists confirmed deposits with conversion rates", async () => {
    renderWithProviders(<TopUpView />);
    const section = (await screen.findByRole("heading", { name: "Confirmed deposits" })).closest("section")!;
    const table = await within(section).findByRole("table");
    expect(within(table).getAllByRole("row")).toHaveLength(11); // header + 10
    expect(within(table).getAllByText(/XLM per USDC/).length).toBeGreaterThan(0);
    expect(within(section).getByRole("button", { name: "Load more" })).toBeInTheDocument();
  });
});
