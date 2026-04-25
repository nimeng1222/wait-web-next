import { useEffect, useState } from "react";
import { KeyRound, QrCode, ShieldCheck, UserRound } from "lucide-react";

import { ApiError } from "@/shared/utils/http";
import { useLang } from "@/shared/i18n/LangProvider";
import { useAppState } from "@/app/providers/AppStateProvider";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { navigateToAppRedirect } from "@/shared/utils/navigation";
import {
  bindExternalAccount,
  disableTwoFactor,
  enableTwoFactor,
  generateTwoFactorQr,
  getSsoDisplayName,
  unbindExternalAccount,
  updateAccount,
} from "../api";

function Field({ label, inputId, children }: { label: string; inputId: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-2 text-sm">
      <label htmlFor={inputId} className="text-sm font-medium text-muted-foreground">{label}</label>
      {children}
    </div>
  );
}

export function AccountPage() {
  const { lang } = useLang();
  const copy = lang === "zh"
    ? {
        sectionLabel: "Account",
        pageTitle: "账号设置",
        pageDesc: "管理用户名、密码、两步验证和 SSO 绑定状态。",
        currentUsername: "当前用户名",
        twoFA: "2FA",
        sso: "SSO",
        enabled: "已启用",
        disabled: "未启用",
        notBound: "未绑定",
        profileSectionLabel: "Profile",
        profileTitle: "修改用户名",
        profileDesc: "后台会直接更新当前管理员账号名。",
        fieldUsername: "用户名",
        saveUsername: "保存用户名",
        securitySectionLabel: "Security",
        passwordTitle: "修改密码",
        passwordDesc: "更新密码后当前会话会退出，需要重新登录。",
        fieldCurrentPassword: "当前密码",
        fieldNewPassword: "新密码",
        fieldRepeatPassword: "重复新密码",
        updatePassword: "更新密码",
        twoFactorSectionLabel: "Two-Factor",
        twoFactorTitle: "两步验证",
        twoFactorDesc: "先生成二维码，再输入认证器验证码启用；已启用时可直接关闭。",
        generateQr: "生成二维码",
        fieldVerifyCode: "验证码",
        enable2FA: "启用 2FA",
        disable2FA: "关闭 2FA",
        ssoSectionLabel: "SSO",
        ssoTitle: "SSO 绑定",
        ssoDesc: "已绑定时可解除；未绑定时会跳转到后端 OAuth 流程。",
        currentStatus: "当前状态",
        notBoundExternal: "未绑定外部账号",
        unbindSso: "解绑 SSO",
        bindSso: "绑定 SSO",
        errOperationFailed: "操作失败",
        errPasswordMismatch: "两次输入的密码不一致",
        errCurrentPasswordRequired: "请输入当前密码",
        errNoPassword: "请输入新密码并重复确认",
        noticeUsernameUpdated: "用户名已更新",
        noticePasswordUpdated: "密码已更新，即将退出当前登录",
        noticeQrGenerated: "2FA 二维码已生成，请扫码后输入验证码启用",
        notice2FAEnabled: "2FA 已启用",
        notice2FADisabled: "2FA 已关闭",
        noticeSSOUnbound: "SSO 绑定已解除",
        err2FAFailed: "生成 2FA 失败",
        errSSOBindFailed: "绑定 SSO 失败",
      }
    : {
        sectionLabel: "Account",
        pageTitle: "Account Settings",
        pageDesc: "Manage username, password, two-factor authentication, and SSO binding.",
        currentUsername: "Username",
        twoFA: "2FA",
        sso: "SSO",
        enabled: "Enabled",
        disabled: "Disabled",
        notBound: "Not Bound",
        profileSectionLabel: "Profile",
        profileTitle: "Change Username",
        profileDesc: "Updates the current admin account name directly.",
        fieldUsername: "Username",
        saveUsername: "Save Username",
        securitySectionLabel: "Security",
        passwordTitle: "Change Password",
        passwordDesc: "After updating the password, you will be logged out and need to log in again.",
        fieldCurrentPassword: "Current Password",
        fieldNewPassword: "New Password",
        fieldRepeatPassword: "Repeat New Password",
        updatePassword: "Update Password",
        twoFactorSectionLabel: "Two-Factor",
        twoFactorTitle: "Two-Factor Auth",
        twoFactorDesc: "Generate a QR code, then enter the verifier code to enable; or disable directly if already enabled.",
        generateQr: "Generate QR Code",
        fieldVerifyCode: "Verification Code",
        enable2FA: "Enable 2FA",
        disable2FA: "Disable 2FA",
        ssoSectionLabel: "SSO",
        ssoTitle: "SSO Binding",
        ssoDesc: "Unbind if already bound; otherwise redirect to OAuth flow.",
        currentStatus: "Current Status",
        notBoundExternal: "No external account bound",
        unbindSso: "Unbind SSO",
        bindSso: "Bind SSO",
        errOperationFailed: "Operation failed",
        errPasswordMismatch: "Passwords do not match",
        errCurrentPasswordRequired: "Please enter your current password",
        errNoPassword: "Please enter and confirm your new password",
        noticeUsernameUpdated: "Username updated",
        noticePasswordUpdated: "Password updated, logging out...",
        noticeQrGenerated: "QR code generated. Please scan and enter the verification code.",
        notice2FAEnabled: "2FA enabled",
        notice2FADisabled: "2FA disabled",
        noticeSSOUnbound: "SSO binding removed",
        err2FAFailed: "Failed to generate 2FA",
        errSSOBindFailed: "Failed to bind SSO",
      };
  const { session, refreshSession, logout } = useAppState();
  const [username, setUsername] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [password, setPassword] = useState("");
  const [passwordRepeat, setPasswordRepeat] = useState("");
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [twoFactorQr, setTwoFactorQr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setUsername(session.username || "");
  }, [session.username]);

  useEffect(() => {
    return () => {
      if (twoFactorQr) {
        URL.revokeObjectURL(twoFactorQr);
      }
    };
  }, [twoFactorQr]);

  async function runAction(action: () => Promise<void>, successMessage: string, options?: { resetPassword?: boolean; refreshSession?: boolean }) {
    setBusy(true);
    setError(null);
    setNotice(null);

    try {
      await action();
      if (options?.refreshSession) {
        await refreshSession();
      }
      if (options?.resetPassword) {
        setCurrentPassword("");
        setPassword("");
        setPasswordRepeat("");
      }
      setNotice(successMessage);
    } catch (cause) {
      setError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.errOperationFailed);
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdateUsername() {
    if (!session.uuid) return;
    await runAction(() => updateAccount({ uuid: session.uuid ?? "", username }), copy.noticeUsernameUpdated, { refreshSession: true });
  }

  async function handleUpdatePassword() {
    if (!session.uuid) return;
    if (!currentPassword) {
      setError(copy.errCurrentPasswordRequired);
      return;
    }
    if (!password || !passwordRepeat) {
      setError(copy.errNoPassword);
      return;
    }
    if (password !== passwordRepeat) {
      setError(copy.errPasswordMismatch);
      return;
    }

    await runAction(() => updateAccount({ uuid: session.uuid ?? "", password, currentPassword }), copy.noticePasswordUpdated, { resetPassword: true });

    await logout();
    window.location.href = "/";
  }

  async function handleGenerateTwoFactor() {
    setBusy(true);
    setError(null);
    setNotice(null);

    try {
      const qrUrl = await generateTwoFactorQr();
      setTwoFactorQr(qrUrl);
      setNotice(copy.noticeQrGenerated);
    } catch (cause) {
      setError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.err2FAFailed);
    } finally {
      setBusy(false);
    }
  }

  async function handleEnableTwoFactor() {
    await runAction(
      async () => {
        await enableTwoFactor(twoFactorCode);
        setTwoFactorCode("");
        await refreshSession();
      },
      copy.notice2FAEnabled,
      { refreshSession: true },
    );
  }

  async function handleDisableTwoFactor() {
    await runAction(() => disableTwoFactor(), copy.notice2FADisabled, { refreshSession: true });
  }

  async function handleBindSso() {
    setBusy(true);
    setError(null);
    setNotice(null);

    try {
      const payload = await bindExternalAccount();
      navigateToAppRedirect(payload.redirect || "/api/oauth", "/api/oauth");
    } catch (cause) {
      setError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.errSSOBindFailed);
      setBusy(false);
    }
  }

  async function handleUnbindSso() {
    await runAction(() => unbindExternalAccount(), copy.noticeSSOUnbound, { refreshSession: true });
  }

  const usernameFieldId = "account-username";
  const currentPasswordFieldId = "account-current-password";
  const newPasswordFieldId = "account-new-password";
  const repeatPasswordFieldId = "account-repeat-password";
  const twoFactorFieldId = "account-two-factor-code";

  return (
    <div className="grid gap-6">
      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader>
          <div className="text-sm font-medium text-primary">{copy.sectionLabel}</div>
          <CardTitle className="mt-2 text-3xl">{copy.pageTitle}</CardTitle>
          <CardDescription className="mt-2">{copy.pageDesc}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.currentUsername}</div>
            <div className="mt-2 text-lg font-semibold text-foreground">{session.username}</div>
          </div>
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.twoFA}</div>
            <div className="mt-2"><Badge variant={session["2fa_enabled"] ? "default" : "outline"}>{session["2fa_enabled"] ? copy.enabled : copy.disabled}</Badge></div>
          </div>
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4 sm:col-span-2 lg:col-span-1">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.sso}</div>
            <div className="mt-2 text-sm font-semibold text-foreground">{session.sso_id ? getSsoDisplayName(session) : copy.notBound}</div>
          </div>
        </CardContent>
      </Card>

      {error ? <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div> : null}
      {notice ? <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-600 dark:text-emerald-400">{notice}</div> : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <div className="flex items-center gap-2 text-sm font-medium text-primary">
              <UserRound className="h-4 w-4" />
              Profile
            </div>
            <CardTitle className="text-xl">{copy.profileTitle}</CardTitle>
            <CardDescription>{copy.profileDesc}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <Field label={copy.fieldUsername} inputId={usernameFieldId}>
              <input id={usernameFieldId} className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={username} onChange={(event) => setUsername(event.target.value)} />
            </Field>
            <div className="grid gap-2 sm:flex sm:justify-end">
              <Button type="button" disabled={busy || !session.uuid} onClick={() => void handleUpdateUsername()}>
                {copy.saveUsername}
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <div className="flex items-center gap-2 text-sm font-medium text-primary">
              <KeyRound className="h-4 w-4" />
              Security
            </div>
            <CardTitle className="text-xl">{copy.passwordTitle}</CardTitle>
            <CardDescription>{copy.passwordDesc}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <Field label={copy.fieldCurrentPassword} inputId={currentPasswordFieldId}>
              <input id={currentPasswordFieldId} className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} autoComplete="current-password" />
            </Field>
            <Field label={copy.fieldNewPassword} inputId={newPasswordFieldId}>
              <input id={newPasswordFieldId} className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" />
            </Field>
            <Field label={copy.fieldRepeatPassword} inputId={repeatPasswordFieldId}>
              <input id={repeatPasswordFieldId} className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" type="password" value={passwordRepeat} onChange={(event) => setPasswordRepeat(event.target.value)} autoComplete="new-password" />
            </Field>
            <div className="grid gap-2 sm:flex sm:justify-end">
              <Button type="button" disabled={busy || !session.uuid} onClick={() => void handleUpdatePassword()}>
                {copy.updatePassword}
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <div className="flex items-center gap-2 text-sm font-medium text-primary">
              <ShieldCheck className="h-4 w-4" />
              Two-Factor
            </div>
            <CardTitle className="text-xl">{copy.twoFactorTitle}</CardTitle>
            <CardDescription>{copy.twoFactorDesc}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            {twoFactorQr ? (
              <div className="flex justify-center rounded-2xl border border-border/60 bg-background/70 p-4">
                <img className="max-h-60 rounded-xl" src={twoFactorQr} alt="2FA QR" />
              </div>
            ) : null}

            {!session["2fa_enabled"] ? (
              <>
                <div className="grid gap-2 sm:flex sm:flex-wrap">
                  <Button variant="outline" type="button" disabled={busy} onClick={() => void handleGenerateTwoFactor()}>
                    <QrCode className="h-4 w-4" />
                    {copy.generateQr}
                  </Button>
                </div>
                <Field label={copy.fieldVerifyCode} inputId={twoFactorFieldId}>
                  <input id={twoFactorFieldId} className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={twoFactorCode} onChange={(event) => setTwoFactorCode(event.target.value)} />
                </Field>
                <div className="grid gap-2 sm:flex sm:justify-end">
                  <Button type="button" disabled={busy || !twoFactorCode.trim()} onClick={() => void handleEnableTwoFactor()}>
                    {copy.enable2FA}
                  </Button>
                </div>
              </>
            ) : (
              <div className="grid gap-2 sm:flex sm:justify-end">
                <Button variant="destructive" type="button" disabled={busy} onClick={() => void handleDisableTwoFactor()}>
                  {copy.disable2FA}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <div className="text-sm font-medium text-primary">{copy.ssoSectionLabel}</div>
            <CardTitle className="text-xl">{copy.ssoTitle}</CardTitle>
            <CardDescription>{copy.ssoDesc}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.currentStatus}</div>
              <div className="mt-2 break-all text-sm font-semibold text-foreground">{session.sso_id ? `${getSsoDisplayName(session)} / ${session.sso_id}` : copy.notBoundExternal}</div>
            </div>
            <div className="grid gap-2 sm:flex sm:justify-end">
              {session.sso_id ? (
                <Button variant="destructive" type="button" disabled={busy} onClick={() => void handleUnbindSso()}>
                  {copy.unbindSso}
                </Button>
              ) : (
                <Button type="button" disabled={busy} onClick={() => void handleBindSso()}>
                  {copy.bindSso}
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
