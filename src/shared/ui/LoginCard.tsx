import { useMemo, useState } from "react";
import { LogIn, ShieldCheck } from "lucide-react";

import { useAppState } from "@/app/providers/AppStateProvider";
import { ApiError } from "@/shared/utils/http";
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
  const { lang } = useLang();
  const { publicInfo, session, login } = useAppState();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [requiresTwoFactor, setRequiresTwoFactor] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const copy = lang === "zh"
    ? {
        defaultTitle: "登录",
        defaultDesc: "请输入账户信息以继续访问。",
        sessionActive: "已登录",
        sessionDesc: "当前账号：{username}",
        username: "用户名",
        password: "密码",
        twoFactor: "2FA 验证码",
        usernamePlaceholder: "admin",
        passwordPlaceholder: "请输入密码",
        twoFactorPlaceholder: "000000",
        login: "登录",
        loggingIn: "登录中...",
        loginFailed: "登录失败",
        oauthLogin: "使用 {provider} 登录",
        onlyOAuth: "当前站点已关闭密码登录，只保留 OAuth 登录入口。",
        authentication: "Authentication",
      }
    : {
        defaultTitle: "Login",
        defaultDesc: "Enter your credentials to continue.",
        sessionActive: "Session Active",
        sessionDesc: "Current account: {username}",
        username: "Username",
        password: "Password",
        twoFactor: "2FA Code",
        usernamePlaceholder: "admin",
        passwordPlaceholder: "Enter password",
        twoFactorPlaceholder: "000000",
        login: "Login",
        loggingIn: "Logging in...",
        loginFailed: "Login failed",
        oauthLogin: "Sign in with {provider}",
        onlyOAuth: "Password login is disabled. Only OAuth is available.",
        authentication: "Authentication",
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

  return (
    <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
      <CardHeader>
        <div className="flex items-center gap-2 text-sm font-medium text-primary">
          <LogIn className="h-4 w-4" />
          {copy.authentication}
        </div>
        <CardTitle className="text-3xl">{displayTitle}</CardTitle>
        <CardDescription>{displayDesc}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        {passwordLoginEnabled ? (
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
        {oauthEnabled ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" type="button" onClick={handleOAuth} disabled={submitting}>
              {copy.oauthLogin.replace("{provider}", oauthProvider)}
            </Button>
          </div>
        ) : null}
        {onlyOAuthLogin ? <div className="text-sm text-muted-foreground">{copy.onlyOAuth}</div> : null}
      </CardContent>
    </Card>
  );
}
