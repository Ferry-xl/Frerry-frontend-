import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { db } from "@/mocks/db";
import { ownerSession, renderWithProviders } from "@/test/render";
import { KeysView } from "./keys-view";

async function rowFor(label: string) {
  const cell = await screen.findByRole("cell", { name: label });
  return cell.closest("tr") as HTMLElement;
}

describe("KeysView", () => {
  it("lists keys by prefix only", async () => {
    renderWithProviders(<KeysView />);
    const row = await rowFor("Production backend");
    expect(within(row).getByText("rly_live_Pq7Lm2Xa…")).toBeInTheDocument();
    expect(within(row).getByText("Active")).toBeInTheDocument();
  });

  it("shows a new key once, then only its prefix", async () => {
    const user = userEvent.setup();
    renderWithProviders(<KeysView />);
    await user.click(await screen.findByRole("button", { name: "Create key" }));
    await user.type(screen.getByLabelText("Label"), "CI runner");
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Create key" }));

    const secretDialog = await screen.findByRole("dialog", { name: "Your new API key" });
    const secret = within(secretDialog).getByTestId("one-time-secret").textContent!;
    expect(secret).toMatch(/^rly_live_[A-Za-z0-9]{40}$/);

    // Cannot dismiss until the user confirms they saved it.
    const done = within(secretDialog).getByRole("button", { name: "Done" });
    expect(done).toBeDisabled();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog", { name: "Your new API key" })).toBeInTheDocument();

    await user.click(within(secretDialog).getByLabelText("I have saved this API key"));
    await user.click(done);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    const row = await rowFor("CI runner");
    expect(within(row).getByText(`${secret.slice(0, 17)}…`)).toBeInTheDocument();
    expect(document.body.textContent).not.toContain(secret);
  });

  it("validates the label", async () => {
    const user = userEvent.setup();
    renderWithProviders(<KeysView />);
    await user.click(await screen.findByRole("button", { name: "Create key" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Create key" }));
    expect(await screen.findByText("Enter a label.")).toBeInTheDocument();
  });

  it("rotates with a grace period and shows the new key", async () => {
    const user = userEvent.setup();
    renderWithProviders(<KeysView />);
    const row = await rowFor("Staging");
    await user.click(within(row).getByRole("button", { name: "Actions for Staging" }));
    await user.click(await screen.findByRole("menuitem", { name: "Rotate" }));
    await user.click(screen.getByRole("button", { name: "Rotate key" }));

    const secretDialog = await screen.findByRole("dialog", { name: "Your rotated API key" });
    await user.click(within(secretDialog).getByLabelText("I have saved this API key"));
    await user.click(within(secretDialog).getByRole("button", { name: "Done" }));

    await waitFor(() => expect(screen.getByText(/Expires in 24 hours/)).toBeInTheDocument());
    expect(db.tenants[0].keys.filter((k) => k.label === "Staging")).toHaveLength(2);
  });

  it("revokes after confirmation", async () => {
    const user = userEvent.setup();
    renderWithProviders(<KeysView />);
    const row = await rowFor("Production backend");
    await user.click(within(row).getByRole("button", { name: "Actions for Production backend" }));
    await user.click(await screen.findByRole("menuitem", { name: "Revoke" }));
    expect(screen.getByRole("alertdialog", { name: "Revoke “Production backend”?" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Revoke key" }));
    await waitFor(async () => expect(within(await rowFor("Production backend")).getByText("Revoked")).toBeInTheDocument());
  });

  it("is read-only for viewers", async () => {
    db.testSessionUserId = "usr_viewer";
    renderWithProviders(<KeysView />, { session: { ...ownerSession, role: "viewer" } });
    await rowFor("Production backend");
    expect(screen.getByText(/view-only access/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create key" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Actions for/ })).not.toBeInTheDocument();
  });

  it("shows an empty state", async () => {
    db.tenants[0].keys = [];
    renderWithProviders(<KeysView />);
    expect(await screen.findByText("No API keys yet")).toBeInTheDocument();
  });
});
