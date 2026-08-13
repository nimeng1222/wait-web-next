import { useEffect, useMemo, useState } from "react";
import { KeyRound, ShieldCheck } from "lucide-react";

import { ApiError } from "@/shared/utils/http";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { AlertBanner } from "@/shared/ui/AlertBanner";
import { LoadingView } from "@/shared/ui/LoadingView";
import { StatCard } from "@/shared/ui/StatCard";
import { useLang } from "@/shared/i18n/LangProvider";
import { deferEffectTask } from "@/shared/utils/deferredEffect";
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
  const { t } = useLang();
  const copy = {
    loadingTitle: t("signOn.loadingTitle"),
    loadingDesc: t("signOn.loadingDesc"),
    signOnEn: t("signOn.signOnEn"),
    signOnZh: t("signOn.signOnZh"),
    headerDesc: t("signOn.headerDesc"),
    passwordLogin: t("signOn.passwordLogin"),
    sso: t("signOn.sso"),
    currentProvider: t("signOn.currentProvider"),
    disabled: t("signOn.disabled"),
    enabled: t("signOn.enabled"),
    notEnabled: t("signOn.notEnabled"),
    loginMethodsEn: t("signOn.loginMethodsEn"),
    loginMethodsZh: t("signOn.loginMethodsZh"),
    loginMethodsDesc: t("signOn.loginMethodsDesc"),
    disablePasswordLogin: t("signOn.disablePasswordLogin"),
    enableSso: t("signOn.enableSso"),
    apiKeyEn: t("signOn.apiKeyEn"),
    apiKeyDesc: t("signOn.apiKeyDesc"),
    apiKeyLabel: t("signOn.apiKeyLabel"),
    apiKeyPlaceholder: t("signOn.apiKeyPlaceholder"),
    generateApiKey: t("signOn.generateApiKey"),
    saving: t("signOn.saving"),
    saveApiKey: t("signOn.saveApiKey"),
    ssoProviderEn: t("signOn.ssoProviderEn"),
    ssoProviderDesc: t("signOn.ssoProviderDesc"),
    oauthCallback: t("signOn.oauthCallback"),
    loadingProviderConfig: t("signOn.loadingProviderConfig"),
    saveProviderConfig: t("signOn.saveProviderConfig"),
    providerSaved: (name: string) => t("signOn.providerSaved").replace("{name}", name),
    saveSignOnFailed: t("signOn.saveSignOnFailed"),
    loadOidcProvidersFailed: t("signOn.loadOidcProvidersFailed"),
    loadProviderConfigFailed: t("signOn.loadProviderConfigFailed"),
    saveProviderFailed: t("signOn.saveProviderFailed"),
    apiKeyMinLength: t("signOn.apiKeyMinLength"),
    pleaseFill: (name: string) => t("signOn.pleaseFill").replace("{name}", name),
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
    return deferEffectTask(() => setApiKey(settings.api_key || ""));
  }, [settings.api_key]);

  useEffect(() => {
    let cancelled = false;

    if (loading) {
      return undefined;
    }

    return deferEffectTask(() => {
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

      return () => { cancelled = true; };
    });
  }, [copy.loadOidcProvidersFailed, loading, settings.o_auth_provider]);

  useEffect(() => {
    let cancelled = false;

    if (!currentProvider) {
      return undefined;
    }

    const fields = providerDefs[currentProvider] || [];
    return deferEffectTask(() => {
      setProviderLoading(true);
      setSubmitError(null);

      void fetchOidcProviderConfig(currentProvider)
      .then((config) => {
        if (cancelled) {
          return;
        }

        // 声明时不给初值：两条分支都必然赋值，多余的初值会被 no-useless-assignment 命中。
        let parsed: Record<string, unknown>;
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

      return () => { cancelled = true; };
    });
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
          <StatCard label={copy.passwordLogin}>
            <Badge variant={!settings.disable_password_login ? "default" : "outline"}>{settings.disable_password_login ? copy.disabled : copy.enabled}</Badge>
          </StatCard>
          <StatCard label={copy.sso}>
            <Badge variant={settings.o_auth_enabled ? "default" : "outline"}>{settings.o_auth_enabled ? copy.enabled : copy.notEnabled}</Badge>
          </StatCard>
          <StatCard label={copy.currentProvider} className="sm:col-span-2 lg:col-span-1" valueClassName="text-sm">{settings.o_auth_provider || "—"}</StatCard>
        </CardContent>
      </Card>

      {error ? <AlertBanner variant="error">{error}</AlertBanner> : null}
      {submitError ? <AlertBanner variant="error">{submitError}</AlertBanner> : null}
      {actionState ? <AlertBanner variant="success">{actionState}</AlertBanner> : null}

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
