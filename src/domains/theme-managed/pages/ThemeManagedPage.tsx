import { useEffect, useMemo, useState } from "react";
import { Palette, Save } from "lucide-react";

import { asJsonRequest, requestEnvelope } from "@/shared/utils/http";
import { useAppState } from "@/app/providers/AppStateProvider";
import { useLang } from "@/shared/i18n/LangProvider";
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
  const { lang } = useLang();
  const { publicInfo, refreshPublicInfo } = useAppState();
  const theme = typeof publicInfo?.theme === "string" && publicInfo.theme.trim() ? publicInfo.theme : "default";
  const themeSettings = publicInfo?.theme_settings;
  const language = typeof navigator !== "undefined" ? navigator.language : "zh-CN";

  const copy = useMemo(() => (
    lang === "zh"
      ? {
        loadingTitle: "正在加载主题托管配置",
        loadingDesc: "正在读取当前主题的动态字段配置。",
        loadError: (status: number) => `加载主题配置失败（${status}）`,
        loadErrorFallback: "加载主题配置失败",
        fillRequired: (name: string) => `请填写 ${name}`,
        saveSuccess: "主题配置已保存",
        saveError: "保存主题配置失败",
        pageTitle: "主题托管配置",
        pageDesc: (t: string) => `当前主题：${t}。根据主题声明动态渲染配置项。`,
        themeManaged: "Theme Managed",
        saving: "保存中...",
        saveAll: "保存全部配置",
        noFields: "当前主题没有声明可托管配置项。",
        dynamicFields: "Dynamic Fields",
        fieldsTitle: "配置项列表",
        fieldsDesc: "保留动态字段驱动逻辑，只统一到新卡片和表单视觉体系。",
        groupDefault: "分组",
      }
      : {
        loadingTitle: "Loading theme configuration",
        loadingDesc: "Reading dynamic field configuration for the current theme.",
        loadError: (status: number) => `Failed to load theme configuration (${status})`,
        loadErrorFallback: "Failed to load theme configuration",
        fillRequired: (name: string) => `Please fill in ${name}`,
        saveSuccess: "Theme configuration saved",
        saveError: "Failed to save theme configuration",
        pageTitle: "Theme Managed Configuration",
        pageDesc: (t: string) => `Current theme: ${t}. Dynamically renders configuration items declared by the theme.`,
        themeManaged: "Theme Managed",
        saving: "Saving...",
        saveAll: "Save All",
        noFields: "The current theme has no managed configuration items declared.",
        dynamicFields: "Dynamic Fields",
        fieldsTitle: "Configuration Items",
        fieldsDesc: "Preserves dynamic field-driven logic, unified under the new card and form visual system.",
        groupDefault: "Group",
      }
  ), [lang]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionState, setActionState] = useState<string | null>(null);
  const [fields, setFields] = useState<ThemeField[]>([]);
  const [values, setValues] = useState<Record<string, unknown>>({});

  useEffect(() => {
    let cancelled = false;

    async function loadThemeConfig() {
      setLoading(true);
      setError(null);
      setActionState(null);

      try {
        const response = await fetch(`/themes/${encodeURIComponent(theme)}/wait-theme.json`, {
          cache: "no-cache",
          credentials: "include",
        });

        if (!response.ok) {
          throw new Error(copy.loadError(response.status));
        }

        const payload = await response.json();
        const rawFields = Array.isArray(payload?.configuration?.data) ? (payload.configuration.data as ThemeField[]) : [];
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
          setFields(normalizedFields);
          setValues(initialValues);
        }
      } catch (cause) {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : copy.loadErrorFallback);
          setFields([]);
          setValues({});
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

      {error ? <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div> : null}
      {actionState ? <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-600 dark:text-emerald-400">{actionState}</div> : null}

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
