import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, resetCsrfToken } from "@/lib/api/client";
import type { LoginResponse, Session, TotpSetupResponse } from "@/lib/api/types";
import type { LoginValues } from "./schemas";

export function useLogin() {
  return useMutation({
    mutationFn: (values: LoginValues) => api<LoginResponse>("/auth/login", { method: "POST", body: values }),
  });
}

export function useLoginTotp() {
  return useMutation({
    mutationFn: (body: { challengeId: string; code: string }) => api<LoginResponse>("/auth/login/totp", { method: "POST", body }),
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<void>("/auth/logout", { method: "POST" }),
    onSettled: () => {
      qc.clear();
      resetCsrfToken();
    },
  });
}

export function useTotpSetup() {
  return useMutation({
    mutationFn: () => api<TotpSetupResponse>("/auth/totp/setup", { method: "POST" }),
  });
}

export function useTotpConfirm() {
  return useMutation({
    mutationFn: (code: string) => api<void>("/auth/totp/confirm", { method: "POST", body: { code } }),
  });
}

export function useTotpDisable() {
  return useMutation({
    mutationFn: (code: string) => api<void>("/auth/totp", { method: "DELETE", body: { code } }),
  });
}

export function landingPath(session: Session, next: string | null): string {
  if (next && !(next.startsWith("/ops") && !session.isOperator)) return next;
  return session.tenant ? "/" : "/ops";
}
