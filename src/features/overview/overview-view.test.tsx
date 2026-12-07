import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import { db } from "@/mocks/db";
import { renderWithProviders } from "@/test/render";
import { server } from "@/test/msw";
import { OverviewView } from "./overview-view";

describe("OverviewView", () => {
  it("shows key figures in XLM to 7 dp with labelled estimates", async () => {
    renderWithProviders(<OverviewView />);
    const figures = await screen.findByRole("region", { name: "Key figures" });
    const budget = (await within(figures).findByRole("heading", { name: "Budget remaining" })).closest("[data-slot=card]") as HTMLElement;
    expect(within(budget).getByText("1,234.5000000 XLM")).toBeInTheDocument();
    expect(await within(budget).findByText("(estimate)")).toBeInTheDocument();
    expect(within(figures).getByText("18,342")).toBeInTheDocument();
    expect(within(figures).getByText("97.3%")).toBeInTheDocument();
  });

  it("warns when the budget is below the threshold", async () => {
    renderWithProviders(<OverviewView />);
    expect(await screen.findByText("Your budget is running low")).toBeInTheDocument();
  });

  it("does not warn when the budget is healthy", async () => {
    db.tenants[0].balance = 5_000_0000000n;
    renderWithProviders(<OverviewView />);
    await screen.findByText("5,000.0000000 XLM");
    expect(screen.queryByText("Your budget is running low")).not.toBeInTheDocument();
  });

  it("shows an error with retry when figures fail to load", async () => {
    server.use(http.get("*/api/tenant/summary", () => HttpResponse.json({ code: "boom", message: "Service unavailable." }, { status: 503 })));
    renderWithProviders(<OverviewView />);
    expect(await screen.findByText("Could not load your figures")).toBeInTheDocument();
    expect(screen.getByText("Service unavailable.")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Try again" }).length).toBeGreaterThan(0);
  });

  it("hides fiat estimates if the price feed fails", async () => {
    server.use(http.get("*/api/prices/xlm", () => HttpResponse.json({ code: "x", message: "x" }, { status: 502 })));
    renderWithProviders(<OverviewView />);
    await screen.findByText("1,234.5000000 XLM");
    expect(screen.queryByText("(estimate)")).not.toBeInTheDocument();
  });

  it("shows an empty state when there is no spend", async () => {
    db.tenants[0].dailySpend = db.tenants[0].dailySpend.map((p) => ({ ...p, stroops: "0", txCount: 0 }));
    renderWithProviders(<OverviewView />);
    expect(await screen.findByText("No spend in this period")).toBeInTheDocument();
  });

  it("switches range and offers a data table", async () => {
    const user = userEvent.setup();
    renderWithProviders(<OverviewView />);
    await user.click(await screen.findByRole("button", { name: "Show data table" }));
    expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(31);

    await user.click(screen.getByRole("button", { name: "7 days" }));
    expect(screen.getByRole("button", { name: "7 days" })).toHaveAttribute("aria-pressed", "true");
    await vi.waitFor(() => expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(8));
  });
});
