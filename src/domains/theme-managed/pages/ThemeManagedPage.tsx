import { useEffect, useMemo, useRef, useState } from "react";
import { Palette, Save } from "lucide-react";

import { ApiError, asJsonRequest, expectRecord, requestEnvelope, requestJson } from "@/shared/utils/http";
import { useAppState } from "@/app/providers/AppStateProvider";
import { useLang } from "@/shared/i18n/LangProvider";
import { AlertBanner } from "@/shared/ui/AlertBanner";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { LoadingView } from "@/shared/ui/LoadingView";

type I18nText = string | Record<string, string>;

type ThemeField = {
  name?: I18nText;
  help?: I18nText;
  type: "title" | "switch" | "select" | "number" | "string" | "richtext";
  key?: string;
  default?: unknown;
  options?: string;
  required?: boolean;
};

function resolveText(value: I18nText | undefined, language: string) {
  if (!value) {
    return "";
  }

  if (typeof value === "string") {
    return value;
  }

  const normalized = language.toLowerCase();
  if (value[normalized]) {
    return value[normalized];
  }

  const exact = Object.entries(value).find(([key]) => key.toLowerCase() === normalized);
  if (exact) {
    return exact[1];
  }

  const prefix = Object.entries(value).find(([key]) => normalized.startsWith(key.toLowerCase()) || key.toLowerCase().startsWith(normalized));
  if (prefix) {
    return prefix[1];
  }

  return value["zh-CN"] || value.zh || value.en || Object.values(value)[0] || "";
}

function parseOptions(options: string | undefined) {
  if (!options) {
    return [];
  }

  return options.split(",").map((item) => item.trim()).filter(Boolean);
}

function Field({ title, help, children }: { title: string; help?: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-2 text-sm">
      <span className="font-medium text-muted-foreground">{title}</span>
      {children}
      {help ? <span className="text-sm text-muted-foreground">{help}</span> : null}
    </label>
  );
}

export function ThemeManagedPage() {
  const { t } = useLang();
  const { publicInfo, refreshPublicInfo } = useAppState();
  const theme = typeof publicInfo?.theme === "string" && publicInfo.theme.trim() ? publicInfo.theme : "default";
  const themeSettings = publicInfo?.theme_settings;
  const language = typeof navigator !== "undefined" ? navigator.language : "zh-CN";

  const copy = useMemo(() => ({
    loadingTitle: t("themeManaged.loadingTitle"),
    loadingDesc: t("themeManaged.loadingDesc"),
    loadError: (status: number) => t("themeManaged.loadError").replace("{status}", String(status)),
    loadErrorFallback: t("themeManaged.loadErrorFallback"),
    fillRequired: (name: string) => t("themeManaged.fillRequired").replace("{name}", String(name)),
    saveSuccess: t("themeManaged.saveSuccess"),
    saveError: t("themeManaged.saveError"),
    pageTitle: t("themeManaged.pageTitle"),
    pageDesc: (themeName: string) => t("themeManaged.pageDesc").replace("{t}", String(themeName)),
    themeManaged: t("themeManaged.themeManaged"),
    saving: t("themeManaged.saving"),
    saveAll: t("themeManaged.saveAll"),
    noFields: t("themeManaged.noFields"),
    dynamicFields: t("themeManaged.dynamicFields"),
    fieldsTitle: t("themeManaged.fieldsTitle"),
    fieldsDesc: t("themeManaged.fieldsDesc"),
    groupDefault: t("themeManaged.groupDefault"),
  }), [t]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionState, setActionState] = useState<string | null>(null);
  const [fields, setFields] = useState<ThemeField[]>([]);
  const [values, setValues] = useState<Record<string, unknown>>({});
  // review-2026-11-30 P3: track the last loaded theme so post-save refreshPublicInfo updates
  // do not flash full-page loading or wipe actionState.
  const loadedThemeRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const isSameThemeRefresh = loadedThemeRef.current === theme;

    async function loadThemeConfig() {
      if (!isSameThemeRefresh) {
        setLoading(true);
        setActionState(null);
      }
      setError(null);

      try {
        // review M3：原实现用裸 fetch 绕过统一 401 兜底。/themes/.../wait-theme.json
        // 是普通 JSON 静态资源，改用 requestJson（init 传 cache: "no-cache"）。
        const payload = await requestJson<Record<string, unknown>>(
          `/themes/${encodeURIComponent(theme)}/wait-theme.json`,
          { cache: "no-cache" },
          (body) => expectRecord(body, "Expected theme configuration object"),
        );

        const configuration =
          payload && typeof payload.configuration === "object" && payload.configuration !== null
            ? (payload.configuration as Record<string, unknown>)
            : {};
        const rawFields = Array.isArray(configuration?.data) ? (configuration.data as ThemeField[]) : [];
        const normalizedFields = rawFields.filter((field) => field && typeof field.type === "string");

        const sourceSettings =
          themeSettings && typeof themeSettings === "object" && themeSettings !== null
            ? (themeSettings as Record<string, unknown>)
            : {};

        const initialValues: Record<string, unknown> = {};

        for (const field of normalizedFields) {
          if (field.type === "title" || !field.key) {
            continue;
          }

          if (sourceSettings[field.key] !== undefined) {
            initialValues[field.key] = sourceSettings[field.key];
          } else if (field.default !== undefined) {
            initialValues[field.key] = field.default;
          } else {
            initialValues[field.key] = field.type === "switch" ? false : "";
          }
        }

        if (!cancelled) {
          loadedThemeRef.current = theme;
          setFields(normalizedFields);
          setValues(initialValues);
        }
      } catch (cause) {
        if (!cancelled) {
          // 静态资源 404/5xx 的 body 是文本错误页，直接展示会塞进整段 HTML；
          // 按状态码回退到本地化文案。
          setError(
            cause instanceof ApiError
              ? copy.loadError(cause.status)
              : cause instanceof Error
                ? cause.message
                : copy.loadErrorFallback,
          );
          if (!isSameThemeRefresh) {
            setFields([]);
            setValues({});
          }
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadThemeConfig();

    return () => {
      cancelled = true;
    };
  }, [copy, theme, themeSettings]);

  const payload = useMemo(() => {
    const body: Record<string, unknown> = {};

    for (const field of fields) {
      if (field.type === "title" || !field.key) {
        continue;
      }

      if (values[field.key] !== undefined) {
        body[field.key] = values[field.key];
      } else if (field.default !== undefined) {
        body[field.key] = field.default;
      }
    }

    return body;
  }, [fields, values]);

  async function saveAll() {
    setSaving(true);
    setError(null);
    setActionState(null);

    try {
      for (const field of fields) {
        if (field.type === "title" || !field.key || !field.required) {
          continue;
        }

        const value = values[field.key];
        if (value === undefined || value === null || (typeof value === "string" && !value.trim())) {
          throw new Error(copy.fillRequired(resolveText(field.name, language) || field.key));
        }
      }

      await requestEnvelope<Record<string, unknown>>(
        `/api/admin/theme/settings?theme=${encodeURIComponent(theme)}`,
        asJsonRequest(payload, { method: "POST" }),
      );

      await refreshPublicInfo();
      setActionState(copy.saveSuccess);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : copy.saveError);
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <LoadingView title={copy.loadingTitle} description={copy.loadingDesc} />;
  }

  return (
    <div className="grid gap-6">
      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="text-sm font-medium text-primary">{copy.themeManaged}</div>
            <CardTitle className="mt-2 text-3xl">{copy.pageTitle}</CardTitle>
            <CardDescription className="mt-2">{copy.pageDesc(theme)}</CardDescription>
          </div>
          {fields.length > 0 ? (
            <Button type="button" className="w-full sm:w-auto" disabled={saving} onClick={() => void saveAll()}>
              <Save className="h-4 w-4" />
              {saving ? copy.saving : copy.saveAll}
            </Button>
          ) : null}
        </CardHeader>
      </Card>

      {error ? <AlertBanner variant="error">{error}</AlertBanner> : null}
      {actionState ? <AlertBanner variant="success">{actionState}</AlertBanner> : null}

      {fields.length === 0 ? (
        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardContent className="p-10 text-center text-sm text-muted-foreground">{copy.noFields}</CardContent>
        </Card>
      ) : (
        <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
          <CardHeader>
            <div className="flex items-center gap-2 text-sm font-medium text-primary">
              <Palette className="h-4 w-4" />
              {copy.dynamicFields}
            </div>
            <CardTitle className="text-xl">{copy.fieldsTitle}</CardTitle>
            <CardDescription>{copy.fieldsDesc}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-6">
            {fields.map((field, index) => {
              if (field.type === "title") {
                return (
                  <div key={`title-${index}`} className="rounded-2xl border border-border/60 bg-background/70 px-4 py-3 text-sm font-semibold text-foreground">
                    {resolveText(field.name, language) || copy.groupDefault}
                  </div>
                );
              }

              if (!field.key) {
                return null;
              }

              const title = resolveText(field.name, language) || field.key;
              const help = resolveText(field.help, language);
              const value = values[field.key];

              if (field.type === "switch") {
                return (
                  <label key={field.key} className="flex items-center justify-between gap-4 rounded-2xl border border-border/60 bg-background/70 px-4 py-4 text-sm">
                    <div>
                      <div className="font-medium text-foreground">{title}</div>
                      {help ? <div className="mt-1 text-sm text-muted-foreground">{help}</div> : null}
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(value)}
                      onChange={(event) => {
                        setValues((current) => ({ ...current, [field.key!]: event.target.checked }));
                      }}
                      className="h-4 w-4"
                    />
                  </label>
                );
              }

              if (field.type === "select") {
                const options = parseOptions(field.options);
                return (
                  <Field key={field.key} title={title} help={help}>
                    <select
                      className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                      value={typeof value === "string" ? value : ""}
                      onChange={(event) => {
                        setValues((current) => ({ ...current, [field.key!]: event.target.value }));
                      }}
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
                  <Field key={field.key} title={title} help={help}>
                    <textarea
                      className="min-h-40 rounded-xl border border-input bg-background px-3 py-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                      value={typeof value === "string" ? value : value === undefined || value === null ? "" : String(value)}
                      onChange={(event) => {
                        setValues((current) => ({ ...current, [field.key!]: event.target.value }));
                      }}
                    />
                  </Field>
                );
              }

              const inputType = field.type === "number" ? "number" : "text";

              return (
                <Field key={field.key} title={title} help={help}>
                  <input
                    className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    type={inputType}
                    value={typeof value === "string" || typeof value === "number" ? String(value) : value === undefined || value === null ? "" : String(value)}
                    onChange={(event) => {
                      const raw = event.target.value;
                      setValues((current) => ({
                        ...current,
                        [field.key!]: field.type === "number" ? (raw === "" ? "" : Number(raw)) : raw,
                      }));
                    }}
                  />
                </Field>
              );
            })}

            <div className="flex justify-end">
              <Button type="button" disabled={saving} onClick={() => void saveAll()}>
                <Save className="h-4 w-4" />
                {saving ? copy.saving : copy.saveAll}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
