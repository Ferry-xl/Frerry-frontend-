import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { db } from "@/mocks/db";
import { ownerSession, renderWithProviders } from "@/test/render";
import { TeamView } from "./team-view";

async function memberRow(name: string) {
  const cell = await screen.findByText(name);
  return cell.closest("tr") as HTMLElement;
}

describe("TeamView", () => {
  it("lists members with role and two-factor status", async () => {
    renderWithProviders(<TeamView />);
    const sam = await memberRow("Sam Developer");
    expect(within(sam).getByText("Developer")).toBeInTheDocument();
    expect(within(sam).getByText("On")).toBeInTheDocument();
    expect(within(await memberRow("Alex Owner")).getByText("(you)")).toBeInTheDocument();
  });

  it("has no actions on your own row, and explains the last owner rule", async () => {
    renderWithProviders(<TeamView />);
    const me = await memberRow("Alex Owner");
    expect(within(me).queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByText(/last owner cannot be removed or demoted/)).toBeInTheDocument();
  });

  it("invites someone and shows the link once", async () => {
    const user = userEvent.setup();
    renderWithProviders(<TeamView />);
    await user.click(await screen.findByRole("button", { name: "Invite member" }));
    const dialog = screen.getByRole("dialog", { name: "Invite a team member" });
    await user.type(within(dialog).getByLabelText("Email"), "Jamie@Acme.test");
    await user.click(within(dialog).getByLabelText(/^Viewer/));
    await user.click(within(dialog).getByRole("button", { name: "Send invitation" }));

    const sent = await screen.findByRole("dialog", { name: "Invitation sent" });
    const link = within(sent).getByLabelText("Invitation link") as HTMLInputElement;
    expect(link.value).toMatch(/\/invite\/[0-9a-f]{48}$/);
    expect(within(sent).getByText(/We emailed jamie@acme.test/)).toBeInTheDocument();
    await user.click(within(sent).getByRole("button", { name: "Done" }));

    const row = (await screen.findByRole("cell", { name: "jamie@acme.test" })).closest("tr")!;
    expect(within(row).getByText("Viewer")).toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain(link.value.split("/invite/")[1]);
  });

  it("shows server errors next to the email field", async () => {
    const user = userEvent.setup();
    renderWithProviders(<TeamView />);
    await user.click(await screen.findByRole("button", { name: "Invite member" }));
    await user.type(screen.getByLabelText("Email"), "dev@acme.test");
    await user.click(screen.getByRole("button", { name: "Send invitation" }));
    expect(await screen.findByText("This person is already on your team.")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
  });

  it("changes a member's role", async () => {
    const user = userEvent.setup();
    renderWithProviders(<TeamView />);
    await user.click(within(await memberRow("Vic Viewer")).getByRole("button", { name: "Actions for Vic Viewer" }));
    await user.click(await screen.findByRole("menuitem", { name: "Change role" }));
    const dialog = screen.getByRole("dialog", { name: "Change role for Vic Viewer" });
    expect(within(dialog).getByLabelText(/^Viewer/)).toBeChecked();
    await user.click(within(dialog).getByLabelText(/^Developer/));
    await user.click(within(dialog).getByRole("button", { name: "Save role" }));
    await waitFor(async () => expect(within(await memberRow("Vic Viewer")).getByText("Developer")).toBeInTheDocument());
    expect(db.users.find((u) => u.id === "usr_viewer")!.role).toBe("developer");
  });

  it("removes a member after confirmation", async () => {
    const user = userEvent.setup();
    renderWithProviders(<TeamView />);
    await user.click(within(await memberRow("Vic Viewer")).getByRole("button", { name: "Actions for Vic Viewer" }));
    await user.click(await screen.findByRole("menuitem", { name: "Remove from team" }));
    expect(screen.getByRole("alertdialog", { name: "Remove Vic Viewer?" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Remove member" }));
    await waitFor(() => expect(screen.queryByText("Vic Viewer")).not.toBeInTheDocument());
  });

  it("marks expired invitations and resends them with a new link", async () => {
    const user = userEvent.setup();
    renderWithProviders(<TeamView />);
    const row = (await screen.findByRole("cell", { name: "morgan@acme.test" })).closest("tr")!;
    expect(within(row).getByText("Expired")).toBeInTheDocument();
    await user.click(within(row).getByRole("button", { name: "Actions for invitation to morgan@acme.test" }));
    await user.click(await screen.findByRole("menuitem", { name: "Resend" }));
    await screen.findByRole("dialog", { name: "Invitation sent" });
    await user.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(within(screen.getByRole("cell", { name: "morgan@acme.test" }).closest("tr")!).getByText(/^Expires in/)).toBeInTheDocument());
  });

  it("cancels an invitation", async () => {
    const user = userEvent.setup();
    renderWithProviders(<TeamView />);
    const row = (await screen.findByRole("cell", { name: "riley@acme.test" })).closest("tr")!;
    await user.click(within(row).getByRole("button", { name: "Actions for invitation to riley@acme.test" }));
    await user.click(await screen.findByRole("menuitem", { name: "Cancel invitation" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Cancel invitation" }));
    await waitFor(() => expect(screen.queryByRole("cell", { name: "riley@acme.test" })).not.toBeInTheDocument());
  });

  it("is read-only for developers and hides invitations", async () => {
    db.testSessionUserId = "usr_dev";
    renderWithProviders(<TeamView />, { session: { ...ownerSession, user: { ...ownerSession.user, id: "usr_dev" }, role: "developer" } });
    await memberRow("Vic Viewer");
    expect(screen.getByText(/Only owners can invite people/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Invite member" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Actions for/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Invitations" })).not.toBeInTheDocument();
  });
});
