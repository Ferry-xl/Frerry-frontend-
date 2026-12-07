import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { db } from "@/mocks/db";
import { CONTRACTS } from "@/mocks/fixtures";
import { ownerSession, renderWithProviders } from "@/test/render";
import { PolicyView } from "./policy-view";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() } }));

const policy = () => db.tenants[0].policy;

async function setup() {
  const user = userEvent.setup();
  renderWithProviders(<PolicyView />);
  await screen.findByText(/Version 3/);
  return user;
}

describe("PolicyView", () => {
  it("reviews changes before saving and saves on confirm", async () => {
    const user = await setup();
    const maxFee = screen.getByLabelText("Maximum fee per transaction");
    await user.clear(maxFee);
    await user.type(maxFee, "0.25");
    await user.click(screen.getByLabelText("Create account"));
    await user.click(screen.getByRole("button", { name: "Review changes" }));

    const dialog = await screen.findByRole("alertdialog", { name: "Save policy changes?" });
    const rows = within(dialog).getAllByRole("row");
    expect(rows.map((r) => r.textContent)).toEqual(
      expect.arrayContaining([
        expect.stringContaining("Allowed: Create account"),
        expect.stringMatching(/Maximum fee per transaction0\.1000000 XLM0\.2500000 XLM/),
      ]),
    );
    expect(policy().maxFeePerTx).toBe("1000000"); // not saved yet

    await user.click(within(dialog).getByRole("button", { name: "Save policy" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(policy().maxFeePerTx).toBe("2500000");
    expect(policy().allowedOperations).toContain("create_account");
    expect(await screen.findByText(/Version 4/)).toBeInTheDocument();
  });

  it("does nothing on cancel", async () => {
    const user = await setup();
    await user.clear(screen.getByLabelText("Daily spend cap"));
    await user.click(screen.getByRole("button", { name: "Review changes" }));
    await user.click(await screen.findByRole("button", { name: "Keep editing" }));
    expect(policy().dailySpendCap).toBe("1000000000");
    expect(screen.getByText("You have unsaved changes.")).toBeInTheDocument();
  });

  it("validates contract IDs before adding them", async () => {
    const user = await setup();
    const input = screen.getByLabelText("Add a contract ID");
    await user.type(input, CONTRACTS[0].slice(0, -1) + "A");
    await user.click(screen.getByRole("button", { name: "Add contract" }));
    expect(screen.getByText(/Enter a valid contract ID/)).toBeInTheDocument();

    await user.clear(input);
    await user.type(input, CONTRACTS[0]);
    await user.click(screen.getByRole("button", { name: "Add contract" }));
    expect(screen.getByText("This contract is already on the list.")).toBeInTheDocument();

    await user.clear(input);
    await user.type(input, `${CONTRACTS[2].toLowerCase()}{Enter}`);
    expect(within(screen.getByRole("list", { name: "Allowed contracts" })).getByText(CONTRACTS[2])).toBeInTheDocument();
  });

  it("blocks saving an empty contract list while contract calls are allowed", async () => {
    const user = await setup();
    for (const c of policy().allowedContracts) await user.click(screen.getByRole("button", { name: `Remove contract ${c}` }));
    await user.click(screen.getByRole("button", { name: "Review changes" }));
    expect(await screen.findByText(/every contract call is rejected/)).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("warns when the max fee is too low for Soroban", async () => {
    const user = await setup();
    const maxFee = screen.getByLabelText("Maximum fee per transaction");
    await user.clear(maxFee);
    await user.type(maxFee, "0.001");
    expect(screen.getByText(/usually cost more than 0\.01 XLM/)).toBeInTheDocument();
  });

  it("explains a version conflict", async () => {
    const user = await setup();
    policy().version = 9; // someone else saved
    await user.clear(screen.getByLabelText("Requests per minute (all users)"));
    await user.type(screen.getByLabelText("Requests per minute (all users)"), "900");
    await user.click(screen.getByRole("button", { name: "Review changes" }));
    await user.click(await screen.findByRole("button", { name: "Save policy" }));
    expect(await screen.findByText("Policy changed by someone else")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Load latest policy" }));
    expect(await screen.findByText(/Version 9/)).toBeInTheDocument();
    expect(screen.getByLabelText("Requests per minute (all users)")).toHaveValue("600");
  });

  it("is read-only for developers", async () => {
    renderWithProviders(<PolicyView />, { session: { ...ownerSession, role: "developer" } });
    await screen.findByText(/Version 3/);
    expect(screen.getByText(/Only owners can change the policy/)).toBeInTheDocument();
    expect(screen.getByLabelText("Maximum fee per transaction")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Review changes" })).not.toBeInTheDocument();
  });
});
