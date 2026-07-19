import { asJsonRequest, requestEnvelope } from "@/shared/utils/http";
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
  const response = await fetch("/api/admin/2fa/generate", {
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error("生成 2FA 二维码失败");
  }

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
