import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/mocks/db";
import { ownerSession, renderWithProviders } from "@/test/render";
import { SettingsView } from "./settings-view";

const router = { replace: vi.fn(), refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

describe("SettingsView", () => {
  beforeEach(() => router.refresh.mockClear());

  it("loads the current settings", async () => {
    renderWithProviders(<SettingsView />);
    expect(await screen.findByLabelText("Organisation name")).toHaveValue("Acme Wallet");
    expect(screen.getByLabelText("Low balance alert (XLM)")).toHaveValue("2000");
    expect(screen.getByLabelText("Email when the balance is low")).toBeChecked();
    expect(screen.getByLabelText("Weekly summary email")).not.toBeChecked();
  });

  it("saves changes and refreshes the header when the name changes", async () => {
    const user = userEvent.setup();
    renderWithProviders(<SettingsView />);
    const name = await screen.findByLabelText("Organisation name");
    await user.clear(name);
    await user.type(name, "Acme Pay");
    const threshold = screen.getByLabelText("Low balance alert (XLM)");
    await user.clear(threshold);
    await user.type(threshold, "150.5");
    await user.click(screen.getByLabelText("Weekly summary email"));
    await user.click(screen.getByRole("button", { name: "Save settings" }));

    await waitFor(() => expect(db.tenants[0].name).toBe("Acme Pay"));
    expect(db.tenants[0].lowBalanceThreshold).toBe(1_505_000_000n);
    expect(db.tenants[0].notifications.weeklySummaryEmail).toBe(true);
    expect(router.refresh).toHaveBeenCalled();
  });

  it("does not refresh the page when only alerts change", async () => {
    const user = userEvent.setup();
    renderWithProviders(<SettingsView />);
    await user.click(await screen.findByLabelText("Weekly summary email"));
    await user.click(screen.getByRole("button", { name: "Save settings" }));
    await waitFor(() => expect(db.tenants[0].notifications.weeklySummaryEmail).toBe(true));
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("validates fields", async () => {
    const user = userEvent.setup();
    renderWithProviders(<SettingsView />);
    await user.clear(await screen.findByLabelText("Organisation name"));
    const threshold = screen.getByLabelText("Low balance alert (XLM)");
    await user.clear(threshold);
    await user.type(threshold, "1.12345678");
    await user.click(screen.getByRole("button", { name: "Save settings" }));
    expect(await screen.findByText("Enter a name.")).toBeInTheDocument();
    expect(screen.getByText(/up to 7 decimal places/)).toBeInTheDocument();
    expect(db.tenants[0].name).toBe("Acme Wallet");
  });

  it("is read-only for developers", async () => {
    db.testSessionUserId = "usr_dev";
    renderWithProviders(<SettingsView />, { session: { ...ownerSession, role: "developer" } });
    expect(await screen.findByLabelText("Organisation name")).toBeDisabled();
    expect(screen.getByText("Only owners can change organisation settings.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save settings" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Security and two-factor/ })).toHaveAttribute("href", "/settings/security");
  });
});
