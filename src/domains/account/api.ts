import { asJsonRequest, requestEnvelope, requestRaw } from "@/shared/utils/http";
import type { AccountSession, BindRedirectPayload } from "./types";

export async function updateAccount(input: { uuid: string; username?: string; password?: string; currentPassword?: string }) {
  // 后端 struct tag 是 snake_case (json:"current_password")，前端用驼峰命名，
  // 这里在发送边界做一次映射，避免字段名不匹配导致后端收到 nil。
  const { currentPassword, ...rest } = input;
  const body = {
    ...rest,
    ...(currentPassword !== undefined ? { current_password: currentPassword } : {}),
  };
  await requestEnvelope<Record<string, unknown>>(
    "/api/admin/update/user",
    asJsonRequest(body, { method: "POST" }),
  );
}

export async function generateTwoFactorQr() {
  // review M3：原实现用裸 fetch 绕过统一 401 兜底。GET 二维码 blob，
  // 改用 requestRaw（返回 Response 并带 401 自动登录兜底）。
  const response = await requestRaw("/api/admin/2fa/generate");
  const blob = await response.blob();
  return URL.createObjectURL(blob);
}

export async function enableTwoFactor(code: string) {
  await requestEnvelope<string>("/api/admin/2fa/enable", asJsonRequest({ code }, { method: "POST" }));
}

export async function disableTwoFactor() {
  await requestEnvelope<string>("/api/admin/2fa/disable", {
    method: "POST",
  });
}

export async function bindExternalAccount() {
  const response = await requestEnvelope<BindRedirectPayload>("/api/admin/oauth2/bind", {
    method: "POST",
  });
  return response.data;
}

export async function unbindExternalAccount() {
  await requestEnvelope<Record<string, unknown>>("/api/admin/oauth2/unbind", {
    method: "POST",
  });
}

export function getSsoDisplayName(account: AccountSession) {
  if (account.sso_type) {
    return account.sso_type;
  }

  if (account.sso_id) {
    return account.sso_id.split("_", 1)[0] || "SSO";
  }

  return "SSO";
}
