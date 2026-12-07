import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { db } from "@/mocks/db";
import { ownerSession, renderWithProviders } from "@/test/render";
import { WebhooksView } from "./webhooks-view";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() } }));

const tenant = () => db.tenants[0];

async function setup() {
  const user = userEvent.setup();
  renderWithProviders(<WebhooksView />);
  await screen.findByLabelText("Endpoint URL");
  return user;
}

describe("WebhooksView", () => {
  it("masks the secret until revealed, then hides it again", async () => {
    const user = await setup();
    const secretBox = screen.getByTestId("webhook-secret");
    expect(secretBox.textContent).toMatch(/^whsec_9fK2•+$/);
    expect(document.body.textContent).not.toContain(tenant().webhookSecret);

    await user.click(screen.getByRole("button", { name: "Reveal" }));
    await waitFor(() => expect(secretBox).toHaveTextContent(tenant().webhookSecret));
    expect(screen.getByRole("button", { name: "Copy signing secret" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Hide" }));
    expect(document.body.textContent).not.toContain(tenant().webhookSecret);
  });

  it("hides a revealed secret automatically", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      renderWithProviders(<WebhooksView />);
      await user.click(await screen.findByRole("button", { name: "Reveal" }));
      await waitFor(() => expect(screen.getByTestId("webhook-secret")).toHaveTextContent(tenant().webhookSecret));
      vi.advanceTimersByTime(61_000);
      await waitFor(() => expect(screen.getByTestId("webhook-secret")).not.toHaveTextContent(tenant().webhookSecret));
    } finally {
      vi.useRealTimers();
    }
  });

  it("rotates the secret after confirmation and shows the new one", async () => {
    const user = await setup();
    const old = tenant().webhookSecret;
    await user.click(screen.getByRole("button", { name: "Rotate secret" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Rotate the signing secret?" });
    await user.click(within(dialog).getByRole("button", { name: "Rotate secret" }));
    await waitFor(() => expect(screen.getByTestId("webhook-secret")).toHaveTextContent(tenant().webhookSecret));
    expect(tenant().webhookSecret).not.toBe(old);
  });

  it("only accepts https URLs", async () => {
    const user = await setup();
    const input = screen.getByLabelText("Endpoint URL");
    await user.clear(input);
    await user.type(input, "http://example.com/hook");
    await user.click(screen.getByRole("button", { name: "Save URL" }));
    expect(await screen.findByText("Enter a public https:// URL.")).toBeInTheDocument();

    await user.clear(input);
    await user.type(input, "https://example.com/hook");
    await user.click(screen.getByRole("button", { name: "Save URL" }));
    await waitFor(() => expect(tenant().webhook.url).toBe("https://example.com/hook"));
  });

  it("sends a test event that appears in the log", async () => {
    const user = await setup();
    const log = screen.getByRole("region", { name: "Delivery log" });
    await within(log).findByRole("table");
    await user.click(screen.getByRole("button", { name: "Send test event" }));
    expect(await within(log).findByText("test")).toBeInTheDocument();
  });

  it("shows response codes, retry status and filters", async () => {
    const user = await setup();
    const log = screen.getByRole("region", { name: "Delivery log" });
    const table = await within(log).findByRole("table");
    expect(within(table).getByText("HTTP 503")).toBeInTheDocument();
    expect(within(table).getByText("Timed out after 10 seconds")).toBeInTheDocument();
    expect(within(table).getByText("2 of 8")).toBeInTheDocument();

    await user.click(within(log).getByRole("button", { name: "Failed" }));
    await waitFor(() => expect(within(within(log).getByRole("table")).queryByText("Delivered")).not.toBeInTheDocument());
    const retry = within(log).getAllByRole("button", { name: /^Retry / })[0];
    await user.click(retry);
    await waitFor(() => expect(tenant().deliveries.some((d) => d.status === "pending")).toBe(true));
  });

  it("is read-only for viewers", async () => {
    renderWithProviders(<WebhooksView />, { session: { ...ownerSession, role: "viewer" } });
    expect(await screen.findByLabelText("Endpoint URL")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Reveal" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Rotate secret" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Send test event" })).not.toBeInTheDocument();
  });
});
