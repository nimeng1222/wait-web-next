import { useEffect, useMemo, useState } from "react";
import { KeyRound, ShieldCheck } from "lucide-react";

import { ApiError } from "@/shared/utils/http";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { LoadingView } from "@/shared/ui/LoadingView";
import { useLang } from "@/shared/i18n/LangProvider";
import { useSiteSettings } from "../hooks/useSiteSettings";
import {
  fetchOidcProviderConfig,
  fetchOidcProviderDefinitions,
  saveOidcProviderConfig,
} from "../api";
import type { OidcFieldDefinition } from "../api";
import type { SiteSettings } from "../types";

function createApiKey() {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let result = "wait-";

  for (let index = 0; index < 32; index += 1) {
    result += chars.charAt(bytes[index] % chars.length);
  }

  return result;
}

function parseOptions(input: string) {
  return input
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function buildInitialValues(fields: OidcFieldDefinition[], source: Record<string, unknown>) {
  const next: Record<string, string> = {};

  for (const field of fields) {
    const current = source[field.name];
    next[field.name] = typeof current === "string" ? current : field.default || "";
  }

  return next;
}

function Field({ label, children, help }: { label: string; children: React.ReactNode; help?: string }) {
  return (
    <label className="grid gap-2 text-sm">
      <span className="font-medium text-muted-foreground">{label}</span>
      {children}
      {help ? <span className="text-sm text-muted-foreground">{help}</span> : null}
    </label>
  );
}

function ToggleRow({ checked, label, onChange }: { checked: boolean; label: string; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-4 rounded-2xl border border-border/60 bg-background/70 px-4 py-3 text-sm">
      <span className="font-medium text-foreground">{label}</span>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="h-4 w-4" />
    </label>
  );
}

export function SignOnSettingsPage() {
  const { lang } = useLang();
  const copy = lang === "zh" ? {
    loadingTitle: "正在加载登录设置",
    loadingDesc: "正在读取密码登录、SSO 与 OIDC Provider 配置。",
    signOnEn: "Sign-On Settings",
    signOnZh: "登录设置",
    headerDesc: "管理密码登录、单点登录、OIDC Provider 与 API Key。",
    passwordLogin: "密码登录",
    sso: "单点登录",
    currentProvider: "当前 Provider",
    disabled: "已禁用",
    enabled: "已启用",
    notEnabled: "未启用",
    loginMethodsEn: "Login Methods",
    loginMethodsZh: "登录方式",
    loginMethodsDesc: "控制密码登录与单点登录启用状态。",
    disablePasswordLogin: "禁用密码登录",
    enableSso: "启用单点登录",
    apiKeyEn: "API Key",
    apiKeyDesc: "保留旧版 API Key 设置入口，可手动输入或生成随机值。",
    apiKeyLabel: "API Key",
    apiKeyPlaceholder: "wait-...",
    generateApiKey: "生成随机 API Key",
    saving: "保存中...",
    saveApiKey: "保存 API Key",
    ssoProviderEn: "SSO Provider",
    ssoProviderDesc: "动态读取后端暴露的 Provider 字段定义，保存当前消息配置。",
    oauthCallback: "OAuth 回调地址：",
    loadingProviderConfig: "正在加载 Provider 配置。",
    saveProviderConfig: "保存 Provider 配置",
    providerSaved: (name: string) => `${name} 配置已保存`,
    saveSignOnFailed: "保存登录设置失败",
    loadOidcProvidersFailed: "加载 OIDC Provider 列表失败",
    loadProviderConfigFailed: "加载 Provider 配置失败",
    saveProviderFailed: "保存 Provider 配置失败",
    apiKeyMinLength: "API Key 至少需要 12 个字符",
    pleaseFill: (name: string) => `请填写 ${name}`,
  } : {
    loadingTitle: "Loading Sign-On Settings",
    loadingDesc: "Reading password login, SSO, and OIDC Provider configuration.",
    signOnEn: "Sign-On Settings",
    signOnZh: "Sign-On Settings",
    headerDesc: "Manage password login, single sign-on, OIDC Provider, and API Key.",
    passwordLogin: "Password Login",
    sso: "Single Sign-On",
    currentProvider: "Current Provider",
    disabled: "Disabled",
    enabled: "Enabled",
    notEnabled: "Not Enabled",
    loginMethodsEn: "Login Methods",
    loginMethodsZh: "Login Methods",
    loginMethodsDesc: "Control password login and single sign-on enable status.",
    disablePasswordLogin: "Disable Password Login",
    enableSso: "Enable Single Sign-On",
    apiKeyEn: "API Key",
    apiKeyDesc: "Legacy API Key settings entry. Enter manually or generate a random value.",
    apiKeyLabel: "API Key",
    apiKeyPlaceholder: "wait-...",
    generateApiKey: "Generate Random API Key",
    saving: "Saving...",
    saveApiKey: "Save API Key",
    ssoProviderEn: "SSO Provider",
    ssoProviderDesc: "Dynamically read Provider field definitions exposed by the backend and save the current message configuration.",
    oauthCallback: "OAuth Callback URL: ",
    loadingProviderConfig: "Loading Provider configuration.",
    saveProviderConfig: "Save Provider Config",
    providerSaved: (name: string) => `${name} configuration saved`,
    saveSignOnFailed: "Failed to save sign-on settings",
    loadOidcProvidersFailed: "Failed to load OIDC Provider list",
    loadProviderConfigFailed: "Failed to load Provider configuration",
    saveProviderFailed: "Failed to save Provider configuration",
    apiKeyMinLength: "API Key must be at least 12 characters",
    pleaseFill: (name: string) => `Please fill in ${name}`,
  };
  const { settings, loading, error, saving, save } = useSiteSettings();
  const [apiKey, setApiKey] = useState("");
  const [providerDefs, setProviderDefs] = useState<Record<string, OidcFieldDefinition[]>>({});
  const [providerList, setProviderList] = useState<string[]>([]);
  const [currentProvider, setCurrentProvider] = useState("");
  const [providerValues, setProviderValues] = useState<Record<string, string>>({});
  const [providerLoading, setProviderLoading] = useState(false);
  const [providerSaving, setProviderSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [actionState, setActionState] = useState<string | null>(null);

  useEffect(() => {
    setApiKey(settings.api_key || "");
  }, [settings.api_key]);

  useEffect(() => {
    let cancelled = false;

    if (loading) {
      return undefined;
    }

    setProviderLoading(true);
    setSubmitError(null);

    void fetchOidcProviderDefinitions()
      .then((definitions) => {
        if (cancelled) {
          return;
        }

        setProviderDefs(definitions);
        const providers = Object.keys(definitions);
        setProviderList(providers);
        const preferred = settings.o_auth_provider && providers.includes(settings.o_auth_provider) ? settings.o_auth_provider : providers[0] || "";
        setCurrentProvider(preferred);
      })
      .catch((cause) => {
        if (!cancelled) {
          setSubmitError(cause instanceof Error ? cause.message : copy.loadOidcProvidersFailed);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setProviderLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [copy.loadOidcProvidersFailed, loading, settings.o_auth_provider]);

  useEffect(() => {
    let cancelled = false;

    if (!currentProvider) {
      return undefined;
    }

    const fields = providerDefs[currentProvider] || [];
    setProviderLoading(true);
    setSubmitError(null);

    void fetchOidcProviderConfig(currentProvider)
      .then((config) => {
        if (cancelled) {
          return;
        }

        let parsed: Record<string, unknown> = {};
        try {
          parsed = config.addition ? (JSON.parse(config.addition) as Record<string, unknown>) : {};
        } catch {
          parsed = {};
        }
        setProviderValues(buildInitialValues(fields, parsed));
      })
      .catch((cause) => {
        if (cancelled) {
          return;
        }

        const message = cause instanceof ApiError || cause instanceof Error ? cause.message : copy.loadProviderConfigFailed;
        if (/Provider not found/i.test(message)) {
          setProviderValues(buildInitialValues(fields, {}));
          setSubmitError(null);
        } else {
          setSubmitError(message);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setProviderLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [copy.loadProviderConfigFailed, currentProvider, providerDefs]);

  const currentFields = useMemo(() => providerDefs[currentProvider] || [], [currentProvider, providerDefs]);

  async function handleSave(input: Partial<SiteSettings>, fallback = copy.saveSignOnFailed) {
    setSubmitError(null);
    setActionState(null);

    try {
      await save(input);
    } catch (cause) {
      setSubmitError(cause instanceof ApiError || cause instanceof Error ? cause.message : fallback);
    }
  }

  async function handleApiKeySave() {
    const nextValue = apiKey.trim();

    if (nextValue && nextValue.length < 12) {
      setSubmitError(copy.apiKeyMinLength);
      return;
    }

    await handleSave({ api_key: nextValue });
  }

  async function handleProviderSettingsSave() {
    setSubmitError(null);
    setActionState(null);

    for (const field of currentFields) {
      const value = providerValues[field.name] ?? "";
      if (field.required && !String(value).trim()) {
        setSubmitError(copy.pleaseFill(field.name));
        return;
      }
    }

    setProviderSaving(true);

    try {
      await saveOidcProviderConfig({
        name: currentProvider,
        addition: JSON.stringify(providerValues),
      });
      setActionState(copy.providerSaved(currentProvider));
    } catch (cause) {
      setSubmitError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.saveProviderFailed);
    } finally {
      setProviderSaving(false);
    }
  }

  if (loading) {
    return <LoadingView title={copy.loadingTitle} description={copy.loadingDesc} />;
  }

  return (
    <div className="grid gap-6">
      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader>
          <div className="text-sm font-medium text-primary">{copy.signOnEn}</div>
          <CardTitle className="mt-2 text-3xl">{copy.signOnZh}</CardTitle>
          <CardDescription className="mt-2">{copy.headerDesc}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.passwordLogin}</div>
            <div className="mt-2"><Badge variant={!settings.disable_password_login ? "default" : "outline"}>{settings.disable_password_login ? copy.disabled : copy.enabled}</Badge></div>
          </div>
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.sso}</div>
            <div className="mt-2"><Badge variant={settings.o_auth_enabled ? "default" : "outline"}>{settings.o_auth_enabled ? copy.enabled : copy.notEnabled}</Badge></div>
          </div>
          <div className="rounded-2xl border border-border/60 bg-background/70 p-4 sm:col-span-2 lg:col-span-1">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{copy.currentProvider}</div>
            <div className="mt-2 text-sm font-semibold text-foreground">{settings.o_auth_provider || "—"}</div>
          </div>
        </CardContent>
      </Card>

      {error ? <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div> : null}
      {submitError ? <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{submitError}</div> : null}
      {actionState ? <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-600 dark:text-emerald-400">{actionState}</div> : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <div className="flex items-center gap-2 text-sm font-medium text-primary">
              <ShieldCheck className="h-4 w-4" />
              {copy.loginMethodsEn}
            </div>
            <CardTitle className="text-xl">{copy.loginMethodsZh}</CardTitle>
            <CardDescription>{copy.loginMethodsDesc}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <ToggleRow checked={settings.disable_password_login} label={copy.disablePasswordLogin} onChange={(checked) => void handleSave({ disable_password_login: checked })} />
            <ToggleRow checked={settings.o_auth_enabled} label={copy.enableSso} onChange={(checked) => void handleSave({ o_auth_enabled: checked })} />
          </CardContent>
        </Card>

        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <div className="flex items-center gap-2 text-sm font-medium text-primary">
              <KeyRound className="h-4 w-4" />
              {copy.apiKeyEn}
            </div>
            <CardTitle className="text-xl">{copy.apiKeyEn}</CardTitle>
            <CardDescription>{copy.apiKeyDesc}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <Field label={copy.apiKeyLabel}>
              <input className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder={copy.apiKeyPlaceholder} />
            </Field>
            <div className="grid gap-2 sm:flex sm:flex-wrap sm:justify-end">
              <Button variant="outline" type="button" onClick={() => setApiKey(createApiKey())}>{copy.generateApiKey}</Button>
              <Button type="button" disabled={saving} onClick={() => void handleApiKeySave()}>{saving ? copy.saving : copy.saveApiKey}</Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader>
          <CardTitle className="text-xl">{copy.ssoProviderEn}</CardTitle>
          <CardDescription>{copy.ssoProviderDesc}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label={copy.currentProvider}>
              <select
                className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                value={currentProvider}
                onChange={(event) => {
                  const nextProvider = event.target.value;
                  setCurrentProvider(nextProvider);
                  void handleSave({ o_auth_provider: nextProvider });
                }}
                disabled={providerLoading || providerList.length === 0}
              >
                {providerList.map((provider) => (
                  <option key={provider} value={provider}>{provider}</option>
                ))}
              </select>
            </Field>
            <div className="rounded-2xl border border-border/60 bg-background/70 p-4 text-sm text-muted-foreground">
              {copy.oauthCallback}{window.location.origin}/api/oauth_callback
            </div>
          </div>

          {providerLoading ? <div className="text-sm text-muted-foreground">{copy.loadingProviderConfig}</div> : null}

          {currentFields.length ? (
            <div className="grid gap-4 md:grid-cols-2">
              {currentFields.map((field) => {
                const options = parseOptions(field.options);
                const value = providerValues[field.name] ?? "";
                const label = field.required ? `${field.name} *` : field.name;

                if (field.type === "option" && options.length) {
                  return (
                    <Field key={field.name} label={label} help={field.help}>
                      <select
                        className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                        value={value}
                        onChange={(event) => setProviderValues((current) => ({ ...current, [field.name]: event.target.value }))}
                      >
                        {options.map((option) => (
                          <option key={option} value={option}>{option}</option>
                        ))}
                      </select>
                    </Field>
                  );
                }

                if (field.type === "richtext") {
                  return (
                    <Field key={field.name} label={label} help={field.help}>
                      <textarea
                        className="min-h-36 rounded-xl border border-input bg-background px-3 py-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                        value={value}
                        onChange={(event) => setProviderValues((current) => ({ ...current, [field.name]: event.target.value }))}
                      />
                    </Field>
                  );
                }

                const isSecret = /secret|token|key|password/i.test(field.name);

                return (
                  <Field key={field.name} label={label} help={field.help}>
                    <input
                      className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                      type={isSecret ? "password" : "text"}
                      value={value}
                      onChange={(event) => setProviderValues((current) => ({ ...current, [field.name]: event.target.value }))}
                    />
                  </Field>
                );
              })}
            </div>
          ) : null}

          <div className="grid gap-2 sm:flex sm:justify-end">
            <Button type="button" disabled={providerSaving || !currentProvider} onClick={() => void handleProviderSettingsSave()}>
              {providerSaving ? copy.saving : copy.saveProviderConfig}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
