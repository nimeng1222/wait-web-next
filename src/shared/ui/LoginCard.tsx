import { useCallback, useEffect, useMemo, useState } from "react";
import { LogIn, ShieldCheck } from "lucide-react";

import { useAppState } from "@/app/providers/AppStateProvider";
import { ApiError, asJsonRequest, requestEnvelope } from "@/shared/utils/http";
import { BrandMark } from "@/shared/ui/BrandMark";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { useLang } from "@/shared/i18n/LangProvider";
import { navigateToAppRedirect } from "@/shared/utils/navigation";

type LoginCardProps = {
  title?: string;
  description?: string;
  redirectTo?: string;
};

function Field({ label, inputId, children }: { label: string; inputId: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-2 text-sm">
      <label htmlFor={inputId} className="font-medium text-muted-foreground">{label}</label>
      {children}
    </div>
  );
}

export function LoginCard({
  title,
  description,
  redirectTo,
}: LoginCardProps) {
  const { t } = useLang();
  const { publicInfo, session, login } = useAppState();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [requiresTwoFactor, setRequiresTwoFactor] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // OAuth 回调如果发现账号开了 2FA，只会把用户置为「待验证」并跳回 /admin?oauth_2fa=1，
  // 会话要等这里校验通过才签发。review-2026-07-26 P1-3
  const [oauthPending, setOauthPending] = useState(false);
  const [oauthCode, setOauthCode] = useState("");

  const copy = {
    defaultTitle: t("login.defaultTitle"),
    defaultDesc: t("login.defaultDesc"),
    sessionActive: t("login.sessionActive"),
    sessionDesc: t("login.sessionDesc"),
    username: t("login.username"),
    password: t("login.password"),
    twoFactor: t("login.twoFactor"),
    usernamePlaceholder: t("login.usernamePlaceholder"),
    passwordPlaceholder: t("login.passwordPlaceholder"),
    twoFactorPlaceholder: t("login.twoFactorPlaceholder"),
    login: t("login.login"),
    loggingIn: t("login.loggingIn"),
    loginFailed: t("login.loginFailed"),
    oauthLogin: t("login.oauthLogin"),
    onlyOAuth: t("login.onlyOAuth"),
    authentication: t("login.authentication"),
    oauthTwoFactorPrompt: t("login.oauthTwoFactorPrompt"),
    cancel: t("login.cancel"),
  };

  const passwordLoginEnabled = !publicInfo?.disable_password_login;
  const oauthEnabled = !!publicInfo?.oauth_enable;
  const onlyOAuthLogin = oauthEnabled && !passwordLoginEnabled;

  const formValid = useMemo(() => {
    if (!passwordLoginEnabled) return false;
    if (!username.trim() || !password.trim()) return false;
    if (requiresTwoFactor && !twoFactorCode.trim()) return false;
    return true;
  }, [passwordLoginEnabled, username, password, requiresTwoFactor, twoFactorCode]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!formValid || submitting) return;

    setSubmitting(true);
    setError(null);

    try {
      await login({ username, password, twoFactorCode: twoFactorCode.trim() || undefined });
      setRequiresTwoFactor(false);
      navigateToAppRedirect(redirectTo);
    } catch (cause) {
      const message = cause instanceof ApiError ? cause.message : copy.loginFailed;
      setError(message);
      if (message === "2FA code is required") setRequiresTwoFactor(true);
    } finally {
      setSubmitting(false);
    }
  }

  function handleOAuth() {
    window.location.href = "/api/oauth";
  }

  // 落地时问一次服务端：是否有待验证 2FA 的 OAuth 登录挂着。
  // 这个状态只存在于服务端（5 分钟 TTL），前端不做任何推断。
  //
  // 只在站点启用了 OAuth 时才探测：LoginCard 也会在公开看板（私有站点模式）和
  // 后台未登录态渲染，没这个条件的话每次挂载都会白发一个请求。
  useEffect(() => {
    if (!oauthEnabled) return;
    let cancelled = false;
    // 必须走 requestEnvelope：后端用 api.RespondSuccess 包成 {status,message,data}，
    // 直接读 result.pending 永远是 undefined，验证码表单永远不会出现 ——
    // 开了 2FA 的账号会被彻底挡在 OAuth 登录之外。
    void requestEnvelope<{ pending?: boolean }>("/api/oauth/2fa", {})
      .then((result) => {
        if (!cancelled) setOauthPending(!!result?.data?.pending);
      })
      .catch(() => {
        if (!cancelled) setOauthPending(false);
      });
    return () => {
      cancelled = true;
    };
  }, [oauthEnabled]);

  const handleOAuthTwoFactor = useCallback(
    async (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (!oauthCode.trim() || submitting) return;
      setSubmitting(true);
      setError(null);
      try {
        await requestEnvelope("/api/oauth/2fa", asJsonRequest({ "2fa_code": oauthCode.trim() }, { method: "POST" }));
        setOauthPending(false);
        setOauthCode("");
        // 会话此时才建立，刷新一次让上层状态同步。
        navigateToAppRedirect(redirectTo);
      } catch (cause) {
        setError(cause instanceof ApiError ? cause.message : copy.loginFailed);
      } finally {
        setSubmitting(false);
      }
    },
    [oauthCode, submitting, redirectTo, copy.loginFailed],
  );

  const handleOAuthCancel = useCallback(async () => {
    try {
      await requestEnvelope("/api/oauth/2fa/cancel", asJsonRequest({}, { method: "POST" }));
    } catch {
      // 取消失败不影响用户重新走一遍登录流程；服务端状态 5 分钟后自然过期。
    }
    setOauthPending(false);
    setOauthCode("");
    setError(null);
  }, []);

  const displayTitle = title ?? copy.defaultTitle;
  const displayDesc = description ?? copy.defaultDesc;

  if (session.logged_in) {
    return (
      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader>
          <div className="flex items-center gap-2 text-sm font-medium text-primary">
            <ShieldCheck className="h-4 w-4" />
            {copy.sessionActive}
          </div>
          <CardTitle className="text-3xl">{copy.sessionActive}</CardTitle>
          <CardDescription>{copy.sessionDesc.replace("{username}", session.username)}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const oauthProvider = publicInfo?.oauth_provider === "generic" ? "OAuth" : (publicInfo?.oauth_provider || "OAuth");
  const usernameInputId = "login-username";
  const passwordInputId = "login-password";
  const twoFactorInputId = "login-two-factor";
  const oauthTwoFactorInputId = "login-oauth-two-factor";

  return (
    <Card className="mx-auto max-w-md overflow-hidden border-border/85 bg-card">
      <div className="h-1 bg-gradient-to-r from-primary via-chart-2 to-primary/40" />
      <CardHeader className="pb-4">
        <div className="flex items-center gap-3">
          <BrandMark size="md" />
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-primary">
            <LogIn className="h-3.5 w-3.5" />
            {copy.authentication}
          </div>
        </div>
        <CardTitle className="pt-2 text-2xl">{displayTitle}</CardTitle>
        <CardDescription>{displayDesc}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        {oauthPending ? (
          <form className="grid gap-4" onSubmit={handleOAuthTwoFactor}>
            <div className="rounded-2xl border border-primary/40 bg-primary/5 px-4 py-3 text-sm text-muted-foreground">
              {copy.oauthTwoFactorPrompt}
            </div>
            <Field label={copy.twoFactor} inputId={oauthTwoFactorInputId}>
              <input
                id={oauthTwoFactorInputId}
                className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                value={oauthCode}
                onChange={(e) => setOauthCode(e.target.value)}
                placeholder={copy.twoFactorPlaceholder}
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                disabled={submitting}
              />
            </Field>
            {error ? <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div> : null}
            <div className="flex justify-end gap-2">
              <Button variant="outline" type="button" onClick={handleOAuthCancel} disabled={submitting}>{copy.cancel}</Button>
              <Button type="submit" disabled={!oauthCode.trim() || submitting}>{submitting ? copy.loggingIn : copy.login}</Button>
            </div>
          </form>
        ) : null}
        {!oauthPending && passwordLoginEnabled ? (
          <form className="grid gap-4" onSubmit={handleSubmit}>
            <Field label={copy.username} inputId={usernameInputId}>
              <input id={usernameInputId} className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={username} onChange={(e) => setUsername(e.target.value)} placeholder={copy.usernamePlaceholder} autoComplete="username" disabled={submitting} />
            </Field>
            <Field label={copy.password} inputId={passwordInputId}>
              <input id={passwordInputId} className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={copy.passwordPlaceholder} autoComplete="current-password" disabled={submitting} />
            </Field>
            {requiresTwoFactor ? (
              <Field label={copy.twoFactor} inputId={twoFactorInputId}>
                <input id={twoFactorInputId} className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={twoFactorCode} onChange={(e) => setTwoFactorCode(e.target.value)} placeholder={copy.twoFactorPlaceholder} inputMode="numeric" disabled={submitting} />
              </Field>
            ) : null}
            {error ? <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div> : null}
            <div className="flex justify-end">
              <Button type="submit" disabled={!formValid || submitting}>{submitting ? copy.loggingIn : copy.login}</Button>
            </div>
          </form>
        ) : null}
        {!oauthPending && oauthEnabled ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" type="button" onClick={handleOAuth} disabled={submitting}>
              {copy.oauthLogin.replace("{provider}", oauthProvider)}
            </Button>
          </div>
        ) : null}
        {!oauthPending && onlyOAuthLogin ? <div className="text-sm text-muted-foreground">{copy.onlyOAuth}</div> : null}
      </CardContent>
    </Card>
  );
}
