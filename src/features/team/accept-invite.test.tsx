import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/mocks/db";
import { renderWithProviders } from "@/test/render";
import { AcceptInvite } from "./accept-invite";

const router = { replace: vi.fn(), refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const PENDING = "invpending0000000000000000000000";

describe("AcceptInvite", () => {
  beforeEach(() => {
    router.replace.mockClear();
    db.testSessionUserId = null;
  });

  it("explains who invited you and to what", async () => {
    renderWithProviders(<AcceptInvite token={PENDING} />, { session: null });
    expect(await screen.findByText(/Alex Owner invited you to join/)).toHaveTextContent("Acme Wallet as developer");
    expect(screen.getByLabelText("Email")).toHaveValue("riley@acme.test");
    expect(screen.getByLabelText("Email")).toHaveAttribute("readonly");
  });

  it("validates the password and confirmation", async () => {
    const user = userEvent.setup();
    renderWithProviders(<AcceptInvite token={PENDING} />, { session: null });
    await user.type(await screen.findByLabelText("Your name"), "Riley");
    await user.type(screen.getByLabelText("Password"), "too-short");
    await user.type(screen.getByLabelText("Confirm password"), "different");
    await user.click(screen.getByRole("button", { name: "Join team" }));
    expect(await screen.findByText("Use at least 12 characters.")).toBeInTheDocument();
    expect(screen.getByText("The passwords do not match.")).toBeInTheDocument();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("creates the account and goes to the overview", async () => {
    const user = userEvent.setup();
    renderWithProviders(<AcceptInvite token={PENDING} />, { session: null });
    await user.type(await screen.findByLabelText("Your name"), "Riley Dev");
    await user.type(screen.getByLabelText("Password"), "plenty-long-passphrase");
    await user.type(screen.getByLabelText("Confirm password"), "plenty-long-passphrase");
    await user.click(screen.getByRole("button", { name: "Join team" }));
    await vi.waitFor(() => expect(router.replace).toHaveBeenCalledWith("/"));
    expect(db.users.find((u) => u.email === "riley@acme.test")?.name).toBe("Riley Dev");
  });

  it("shows why an expired or unknown link does not work", async () => {
    renderWithProviders(<AcceptInvite token="invexpired0000000000000000000000" />, { session: null });
    expect(await screen.findByText(/This invitation has expired/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to sign in" })).toHaveAttribute("href", "/login");
  });
});
