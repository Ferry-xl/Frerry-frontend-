import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Session } from "@/lib/api/types";
import { db } from "@/mocks/db";
import { server } from "@/test/msw";
import { renderWithProviders } from "@/test/render";
import { AuditView } from "./audit-view";
import { OpsHomeView } from "./ops-home-view";
import { signedStroops } from "./schemas";
import { SponsorsView } from "./sponsors-view";
import { TenantDetailView } from "./tenant-detail-view";
import { TenantsView } from "./tenants-view";

const router = { replace: vi.fn(), refresh: vi.fn() };
let search = new URLSearchParams();
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/ops/audit", useSearchParams: () => search }));

const operator: Session = {
  user: { id: "usr_ops", email: "ops@relay.test", name: "Jo Operator", totpEnabled: false },
  isOperator: true,
  tenant: null,
  role: null,
};
const renderOps = (ui: React.ReactElement) => renderWithProviders(ui, { session: operator });
const umbrella = () => db.tenants.find((t) => t.id === "ten_umbrella")!;

beforeEach(() => {
  db.testSessionUserId = "usr_ops";
  search = new URLSearchParams();
  router.replace.mockClear();
});

describe("signedStroops", () => {
  it("signs by direction", () => {
    expect(signedStroops({ direction: "credit", amount: "1.5", reason: "x" })).toBe(15_000_000n);
    expect(signedStroops({ direction: "debit", amount: "0.0000001", reason: "x" })).toBe(-1n);
  });
});

describe("OpsHomeView", () => {
  it("shows totals and what needs attention", async () => {
    renderOps(<OpsHomeView />);
    expect(await screen.findByRole("link", { name: "Sponsor 3" })).toHaveAttribute("href", "/ops/sponsors");
    expect(screen.getByRole("link", { name: "Umbrella Games" })).toHaveAttribute("href", "/ops/tenants/ten_umbrella");
    expect(screen.getByText("1 suspended")).toBeInTheDocument();
  });
});

describe("TenantsView", () => {
  it("searches and filters", async () => {
    const user = userEvent.setup();
    renderOps(<TenantsView />);
    expect(await screen.findByRole("link", { name: "Globex Pay" })).toBeInTheDocument();
    await user.type(screen.getByLabelText("Name or ID"), "umbrella");
    await user.click(screen.getByRole("button", { name: "Search" }));
    await waitFor(() => expect(screen.queryByRole("link", { name: "Globex Pay" })).not.toBeInTheDocument());
    const row = screen.getByRole("link", { name: "Umbrella Games" }).closest("tr")!;
    expect(within(row).getByText("Low")).toBeInTheDocument();
  });
});

describe("TenantDetailView", () => {
  it("reviews and applies a credit", async () => {
    const user = userEvent.setup();
    renderOps(<TenantDetailView id="ten_umbrella" />);
    await user.click(await screen.findByRole("button", { name: "Adjust budget" }));
    const dialog = screen.getByRole("dialog", { name: "Adjust budget for Umbrella Games" });
    await user.type(within(dialog).getByLabelText("Amount (XLM)"), "250");
    await user.type(within(dialog).getByLabelText("Reason"), "Goodwill for ticket 5512");
    await user.click(within(dialog).getByRole("button", { name: "Review adjustment" }));

    const confirm = screen.getByRole("dialog", { name: "Confirm adjustment" });
    expect(within(confirm).getByText("312.0000000 XLM")).toBeInTheDocument();
    expect(within(confirm).getByText("+250.0000000 XLM")).toBeInTheDocument();
    expect(within(confirm).getByText("562.0000000 XLM")).toBeInTheDocument();
    await user.click(within(confirm).getByRole("button", { name: "Apply credit" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(umbrella().balance).toBe(562n * 10_000_000n);
    expect(await screen.findByRole("cell", { name: "Goodwill for ticket 5512" })).toBeInTheDocument();
  });

  it("retries with the same idempotency key after a failure", async () => {
    const keys: string[] = [];
    let failed = false;
    server.use(
      http.post("*/api/ops/tenants/:id/adjustments", ({ request }) => {
        keys.push(request.headers.get("idempotency-key")!);
        if (!failed) {
          failed = true;
          return HttpResponse.json({ code: "upstream_unavailable", message: "The Relay service is unreachable." }, { status: 502 });
        }
      }),
    );
    const user = userEvent.setup();
    renderOps(<TenantDetailView id="ten_umbrella" />);
    await user.click(await screen.findByRole("button", { name: "Adjust budget" }));
    await user.click(screen.getByLabelText("Debit (remove XLM)"));
    await user.type(screen.getByLabelText("Amount (XLM)"), "12");
    await user.type(screen.getByLabelText("Reason"), "Reverse duplicate credit 77");
    await user.click(screen.getByRole("button", { name: "Review adjustment" }));
    await user.click(screen.getByRole("button", { name: "Apply debit" }));
    expect(await screen.findByText("The Relay service is unreachable.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Apply debit" }));

    await waitFor(() => expect(umbrella().balance).toBe(300n * 10_000_000n));
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });

  it("validates the adjustment form", async () => {
    const user = userEvent.setup();
    renderOps(<TenantDetailView id="ten_umbrella" />);
    await user.click(await screen.findByRole("button", { name: "Adjust budget" }));
    await user.type(screen.getByLabelText("Amount (XLM)"), "0");
    await user.type(screen.getByLabelText("Reason"), "short");
    await user.click(screen.getByRole("button", { name: "Review adjustment" }));
    expect(await screen.findByText(/greater than 0/)).toBeInTheDocument();
    expect(screen.getByText(/at least 10 characters/)).toBeInTheDocument();
  });

  it("suspends with a reason and shows it", async () => {
    const user = userEvent.setup();
    renderOps(<TenantDetailView id="ten_globex" />);
    await user.click(await screen.findByRole("button", { name: "Suspend" }));
    const dialog = screen.getByRole("dialog", { name: "Suspend Globex Pay?" });
    await user.type(within(dialog).getByLabelText("Reason"), "Fraud review, case 2291");
    await user.click(within(dialog).getByRole("button", { name: "Suspend tenant" }));
    expect(await screen.findByText(/Reason: Fraud review, case 2291/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reactivate" })).toBeInTheDocument();
  });

  it("shows a not found state", async () => {
    renderOps(<TenantDetailView id="ten_nope" />);
    expect(await screen.findByText("Tenant not found")).toBeInTheDocument();
  });
});

describe("SponsorsView", () => {
  it("pauses an account with a reason", async () => {
    const user = userEvent.setup();
    renderOps(<SponsorsView />);
    expect(await screen.findByText("Below 1,000.0000000 XLM")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Pause Sponsor 2" }));
    await user.type(screen.getByLabelText("Reason"), "Rotating keys for maintenance");
    await user.click(screen.getByRole("button", { name: "Pause account" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Resume Sponsor 2" })).toBeInTheDocument());
    expect(screen.getByText("Rotating keys for maintenance")).toBeInTheDocument();
  });

  it("explains why the last active account cannot be paused", async () => {
    db.sponsors[0].status = "paused";
    db.sponsors[1].status = "paused";
    const user = userEvent.setup();
    renderOps(<SponsorsView />);
    await user.click(await screen.findByRole("button", { name: "Pause Sponsor 3" }));
    await user.type(screen.getByLabelText("Reason"), "Rotating keys for maintenance");
    await user.click(screen.getByRole("button", { name: "Pause account" }));
    expect(await screen.findByText(/At least one sponsor account must stay active/)).toBeInTheDocument();
  });
});

describe("AuditView", () => {
  it("lists actions with reasons and filters by type", async () => {
    const user = userEvent.setup();
    renderOps(<AuditView />);
    expect(await screen.findByText("Adjusted budget by +250 XLM")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Sponsor accounts" }));
    await waitFor(() => expect(screen.queryByText("Adjusted budget by +250 XLM")).not.toBeInTheDocument());
    expect(screen.getByText("Paused Sponsor 4")).toBeInTheDocument();
  });

  it("filters to a tenant from the URL and can clear it", async () => {
    search = new URLSearchParams("tenant=ten_globex");
    const user = userEvent.setup();
    renderOps(<AuditView />);
    expect(await screen.findByText("Tenant: Globex Pay")).toBeInTheDocument();
    expect(screen.getAllByRole("row")).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: "Show all tenants" }));
    expect(router.replace).toHaveBeenCalledWith("/ops/audit", { scroll: false });
  });
});
