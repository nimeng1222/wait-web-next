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
  // review-2026-12-10 W-M2: 2FA secret generation mutates server state; use POST so http.ts injects X-CSRF-Token.
  const response = await requestRaw("/api/admin/2fa/generate", { method: "POST" });
  const blob = await response.blob();
  return URL.createObjectURL(blob);
}

export async function enableTwoFactor(code: string) {
  await requestEnvelope<string>("/api/admin/2fa/enable", asJsonRequest({ code }, { method: "POST" }));
}

/**
 * 关闭 2FA 需要出示一个当前有效的验证码。
 *
 * 后端过去只看会话是否有效就直接关闭，等于任何被窃取的会话都能摘掉第二因素 ——
 * 而第二因素的意义正是"光有会话还不够"。review-2026-07-26 P2
 */
export async function disableTwoFactor(code: string) {
  await requestEnvelope<string>(
    "/api/admin/2fa/disable",
    asJsonRequest({ "2fa_code": code }, { method: "POST" }),
  );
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
