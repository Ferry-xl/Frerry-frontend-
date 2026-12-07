import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { ActivityEvent } from "@/lib/api/types";
import { db } from "@/mocks/db";
import { renderWithProviders } from "@/test/render";
import { describeActivity } from "./activity-text";
import { ActivityView } from "./activity-view";

const event = (over: Partial<ActivityEvent>): ActivityEvent => ({
  id: "a",
  category: "keys",
  action: "key.created",
  actor: null,
  target: null,
  detail: null,
  createdAt: new Date().toISOString(),
  ...over,
});

describe("describeActivity", () => {
  it("writes events as sentences", () => {
    expect(describeActivity(event({ action: "key.created", target: "CI" }))).toBe("Created API key “CI”");
    expect(describeActivity(event({ action: "member.role_changed", target: "a@b.test", detail: "viewer → developer" }))).toBe(
      "Changed the role of a@b.test (viewer → developer)",
    );
    expect(describeActivity(event({ action: "policy.updated", target: "Version 4" }))).toBe("Updated the policy to version 4");
    expect(describeActivity(event({ action: "budget.adjusted", target: "+250 XLM", detail: "Goodwill" }))).toBe("Adjusted the budget by +250 XLM: Goodwill");
    expect(describeActivity(event({ action: "tenant.suspended", detail: "Unpaid invoice" }))).toBe("Suspended this account: Unpaid invoice");
  });

  it("falls back to the raw code for unknown actions", () => {
    expect(describeActivity(event({ action: "thing.happened", target: "x", detail: "y" }))).toBe("thing.happened · x · y");
  });
});

describe("ActivityView", () => {
  it("lists events with who and what, and Relay for system events", async () => {
    renderWithProviders(<ActivityView />);
    const row = (await screen.findByText("Invited riley@acme.test as developer")).closest("tr")!;
    expect(within(row).getByText("Alex Owner")).toBeInTheDocument();
    const system = screen.getByText("Confirmed a deposit of 500 XLM").closest("tr")!;
    expect(within(system).getByText("Relay")).toBeInTheDocument();
  });

  it("filters by area", async () => {
    const user = userEvent.setup();
    renderWithProviders(<ActivityView />);
    await screen.findByText("Invited riley@acme.test as developer");
    await user.click(screen.getByRole("button", { name: "API keys" }));
    expect(screen.getByRole("button", { name: "API keys" })).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => expect(screen.queryByText(/Invited riley/)).not.toBeInTheDocument());
    expect(screen.getByText("Created API key “Staging”")).toBeInTheDocument();
  });

  it("pages with load more", async () => {
    const user = userEvent.setup();
    const t = db.tenants[0];
    t.activity = Array.from({ length: 25 }, (_, i) =>
      event({ id: `e${i}`, action: "key.created", target: `Key ${i}`, createdAt: new Date(Date.now() - i * 60_000).toISOString() }),
    );
    renderWithProviders(<ActivityView />);
    await screen.findByText("Created API key “Key 0”");
    expect(screen.queryByText("Created API key “Key 24”")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Load more" }));
    expect(await screen.findByText("Created API key “Key 24”")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();
  });

  it("shows an empty state", async () => {
    db.tenants[0].activity = [];
    renderWithProviders(<ActivityView />);
    expect(await screen.findByText("No activity yet")).toBeInTheDocument();
  });
});
