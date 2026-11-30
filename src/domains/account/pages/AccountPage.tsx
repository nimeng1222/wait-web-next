import { useEffect, useState } from "react";
import { KeyRound, QrCode, ShieldCheck, UserRound } from "lucide-react";

import { ApiError } from "@/shared/utils/http";
import { useLang } from "@/shared/i18n/LangProvider";
import { useAppState } from "@/app/providers/AppStateProvider";
import { AlertBanner } from "@/shared/ui/AlertBanner";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { navigateToAppRedirect } from "@/shared/utils/navigation";
import { StatCard } from "@/shared/ui/StatCard";
import { deferEffectTask } from "@/shared/utils/deferredEffect";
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
  const { t } = useLang();
    const copy = {
    sectionLabel: t("account.sectionLabel"),
    pageTitle: t("account.pageTitle"),
    pageDesc: t("account.pageDesc"),
    currentUsername: t("account.currentUsername"),
    twoFA: t("account.twoFA"),
    sso: t("account.sso"),
    enabled: t("account.enabled"),
    disabled: t("account.disabled"),
    notBound: t("account.notBound"),
    profileSectionLabel: t("account.profileSectionLabel"),
    profileTitle: t("account.profileTitle"),
    profileDesc: t("account.profileDesc"),
    fieldUsername: t("account.fieldUsername"),
    saveUsername: t("account.saveUsername"),
    securitySectionLabel: t("account.securitySectionLabel"),
    passwordTitle: t("account.passwordTitle"),
    passwordDesc: t("account.passwordDesc"),
    fieldCurrentPassword: t("account.fieldCurrentPassword"),
    fieldNewPassword: t("account.fieldNewPassword"),
    fieldRepeatPassword: t("account.fieldRepeatPassword"),
    updatePassword: t("account.updatePassword"),
    twoFactorSectionLabel: t("account.twoFactorSectionLabel"),
    twoFactorTitle: t("account.twoFactorTitle"),
    twoFactorDesc: t("account.twoFactorDesc"),
    generateQr: t("account.generateQr"),
    fieldVerifyCode: t("account.fieldVerifyCode"),
    enable2FA: t("account.enable2FA"),
    disable2FA: t("account.disable2FA"),
    ssoSectionLabel: t("account.ssoSectionLabel"),
    ssoTitle: t("account.ssoTitle"),
    ssoDesc: t("account.ssoDesc"),
    currentStatus: t("account.currentStatus"),
    notBoundExternal: t("account.notBoundExternal"),
    unbindSso: t("account.unbindSso"),
    bindSso: t("account.bindSso"),
    errOperationFailed: t("account.errOperationFailed"),
    errPasswordMismatch: t("account.errPasswordMismatch"),
    errCurrentPasswordRequired: t("account.errCurrentPasswordRequired"),
    errNoPassword: t("account.errNoPassword"),
    noticeUsernameUpdated: t("account.noticeUsernameUpdated"),
    noticePasswordUpdated: t("account.noticePasswordUpdated"),
    noticeQrGenerated: t("account.noticeQrGenerated"),
    notice2FAEnabled: t("account.notice2FAEnabled"),
    notice2FADisabled: t("account.notice2FADisabled"),
    noticeSSOUnbound: t("account.noticeSSOUnbound"),
    err2FAFailed: t("account.err2FAFailed"),
    errSSOBindFailed: t("account.errSSOBindFailed"),
  };
  const { session, refreshSession, logout } = useAppState();
  const [username, setUsername] = useState(() => session.username || "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [password, setPassword] = useState("");
  const [passwordRepeat, setPasswordRepeat] = useState("");
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [twoFactorQr, setTwoFactorQr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    return deferEffectTask(() => setUsername(session.username || ""));
  }, [session.username]);

  useEffect(() => {
    return () => {
      if (twoFactorQr) {
        URL.revokeObjectURL(twoFactorQr);
      }
    };
  }, [twoFactorQr]);

  async function runAction(action: () => Promise<void>, successMessage: string, options?: { resetPassword?: boolean; refreshSession?: boolean }): Promise<boolean> {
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
      return true;
    } catch (cause) {
      setError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.errOperationFailed);
      return false;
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

    // 仅当改密成功时才登出并跳转；失败时留在当前页，错误横幅已由 runAction 设置。
    const ok = await runAction(() => updateAccount({ uuid: session.uuid ?? "", password, currentPassword }), copy.noticePasswordUpdated, { resetPassword: true });
    if (!ok) {
      return;
    }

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
    // 与关闭路径写成同一个形状：runAction 自己会在成功后 refreshSession，
    // 所以内层不能再调一次 —— 原实现内层 await refreshSession() 加上
    // { refreshSession: true }，每次开启 2FA 都会打两次会话刷新请求。
    // 验证码也统一 trim（禁用路径与按钮的可用性判断都是按 trim 后算的）。
    // review-2026-07-27 复审
    const ok = await runAction(
      () => enableTwoFactor(twoFactorCode.trim()),
      copy.notice2FAEnabled,
      { refreshSession: true },
    );
    if (ok) {
      setTwoFactorCode("");
      // review-2026-11-30 P3: clear sensitive TOTP QR blob URL after 2FA is enabled.
      setTwoFactorQr(null);
    }
  }

  async function handleDisableTwoFactor() {
    const ok = await runAction(() => disableTwoFactor(twoFactorCode.trim()), copy.notice2FADisabled, { refreshSession: true });
    // 与启用路径一致：**成功之后**才清空 —— 用过的一次性验证码不该留在输入框里。
    // 失败时保留输入内容：注释一直是这么写的，但原实现无条件清空，于是验证码打错一位
    // 就得整串重打（TOTP 还可能已经跳到下一个窗口）。review-2026-07-27 low
    if (ok) {
      setTwoFactorCode("");
    }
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
          <StatCard label={copy.currentUsername} valueClassName="text-lg">{session.username}</StatCard>
          <StatCard label={copy.twoFA}><Badge variant={session["2fa_enabled"] ? "default" : "outline"}>{session["2fa_enabled"] ? copy.enabled : copy.disabled}</Badge></StatCard>
          <StatCard label={copy.sso} valueClassName="text-sm" className="sm:col-span-2 lg:col-span-1">{session.sso_id ? getSsoDisplayName(session) : copy.notBound}</StatCard>
        </CardContent>
      </Card>

      {error ? <AlertBanner variant="error">{error}</AlertBanner> : null}
      {notice ? <AlertBanner variant="info">{notice}</AlertBanner> : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <div className="flex items-center gap-2 text-sm font-medium text-primary">
              <UserRound className="h-4 w-4" />
              {/* review-2026-11-30 P3: use localized section labels */}
              {copy.profileSectionLabel}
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
              {copy.securitySectionLabel}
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
              {copy.twoFactorSectionLabel}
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
              <>
                {/* 关闭 2FA 同样需要验证码（review-2026-07-26 P2）。 */}
                <Field label={copy.fieldVerifyCode} inputId={twoFactorFieldId}>
                  <input id={twoFactorFieldId} className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={twoFactorCode} onChange={(event) => setTwoFactorCode(event.target.value)} inputMode="numeric" autoComplete="one-time-code" />
                </Field>
                <div className="grid gap-2 sm:flex sm:justify-end">
                  <Button variant="destructive" type="button" disabled={busy || !twoFactorCode.trim()} onClick={() => void handleDisableTwoFactor()}>
                    {copy.disable2FA}
                  </Button>
                </div>
              </>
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
            <StatCard label={copy.currentStatus} valueClassName="break-all text-sm">{session.sso_id ? `${getSsoDisplayName(session)} / ${session.sso_id}` : copy.notBoundExternal}</StatCard>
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
