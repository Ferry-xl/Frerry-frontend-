import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MOCK_PASSWORD, MOCK_TOTP_CODE } from "@/mocks/db";
import { renderWithProviders } from "@/test/render";
import { LoginForm } from "./login-form";

const router = { replace: vi.fn(), refresh: vi.fn() };
let search = new URLSearchParams();
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  useSearchParams: () => search,
}));

async function signIn(email: string, password: string) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Email"), email);
  await user.type(screen.getByLabelText("Password"), password);
  await user.click(screen.getByRole("button", { name: "Sign in" }));
  return user;
}

describe("LoginForm", () => {
  beforeEach(() => {
    router.replace.mockClear();
    search = new URLSearchParams();
  });

  it("validates fields before submitting", async () => {
    renderWithProviders(<LoginForm />, { session: null });
    await userEvent.setup().click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Enter a valid email address.")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
  });

  it("shows a generic error for wrong credentials", async () => {
    renderWithProviders(<LoginForm />, { session: null });
    await signIn("owner@acme.test", "wrong");
    expect(await screen.findByText("Email or password is incorrect.")).toBeInTheDocument();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("signs in and honours a safe next path", async () => {
    search = new URLSearchParams({ next: "/settings/security" });
    renderWithProviders(<LoginForm />, { session: null });
    await signIn("owner@acme.test", MOCK_PASSWORD);
    await vi.waitFor(() => expect(router.replace).toHaveBeenCalledWith("/settings/security"));
  });

  it("ignores an off-site next path", async () => {
    search = new URLSearchParams({ next: "//evil.test" });
    renderWithProviders(<LoginForm />, { session: null });
    await signIn("owner@acme.test", MOCK_PASSWORD);
    await vi.waitFor(() => expect(router.replace).toHaveBeenCalledWith("/"));
  });

  it("asks for a TOTP code when two-factor is on", async () => {
    renderWithProviders(<LoginForm />, { session: null });
    const user = await signIn("dev@acme.test", MOCK_PASSWORD);

    const code = await screen.findByLabelText("Authentication code");
    expect(screen.getByRole("heading", { name: "Two-factor authentication" })).toHaveFocus();

    await user.type(code, "000000");
    await user.click(screen.getByRole("button", { name: "Verify" }));
    expect(await screen.findByText(/That code is not valid/)).toBeInTheDocument();

    await user.clear(code);
    await user.type(code, MOCK_TOTP_CODE);
    await user.click(screen.getByRole("button", { name: "Verify" }));
    await vi.waitFor(() => expect(router.replace).toHaveBeenCalledWith("/"));
  });

  it("sends operators to the operator console", async () => {
    renderWithProviders(<LoginForm />, { session: null });
    await signIn("ops@relay.test", MOCK_PASSWORD);
    await vi.waitFor(() => expect(router.replace).toHaveBeenCalledWith("/ops"));
  });
});
