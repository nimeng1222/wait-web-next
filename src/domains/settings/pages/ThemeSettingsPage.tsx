import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CloudDownload, ImageOff, Upload } from "lucide-react";

import { ApiError } from "@/shared/utils/http";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { LoadingView } from "@/shared/ui/LoadingView";
import { useLang } from "@/shared/i18n/LangProvider";
import { useSiteSettings } from "../hooks/useSiteSettings";
import {
  deleteTheme,
  fetchThemes,
  importTheme,
  previewImportTheme,
  setTheme,
  updateTheme,
  uploadTheme,
} from "../api";
import type { ThemeImportPreview, ThemeInfo } from "../api";

function hasManagedConfig(theme: ThemeInfo | null) {
  if (!theme || !theme.configuration || theme.configuration.type !== "managed") {
    return false;
  }

  const data = theme.configuration.data;
  return Array.isArray(data) && data.length > 0;
}

function themePreviewUrl(theme: ThemeInfo) {
  if (!theme.preview) {
    return "";
  }

  return `/themes/${theme.short}/${theme.preview}`;
}

function InfoTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
      <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="mt-2 text-sm font-semibold text-foreground">{value}</div>
    </div>
  );
}

export function ThemeSettingsPage() {
  const { lang } = useLang();
  const copy = lang === "zh"
    ? {
      sectionLabel: "Theme Settings",
      title: "主题设置",
      description: "管理主题列表、切换、上传、更新、删除与远程导入。",
      loadingTitle: "正在加载主题设置",
      loadingDescription: "正在读取主题列表与当前主题状态。",
      currentTheme: "当前主题",
      themeCount: "主题数量",
      manageable: "可管理配置",
      yes: "是",
      no: "否",
      themeListTitle: "主题列表",
      themeListDescription: "默认主题不可删除。更新会使用主题中已有 URL 或自动推断 GitHub 最新 release。",
      uploadButton: "上传主题 ZIP",
      manageCurrentThemeLink: "管理当前主题配置",
      noThemes: "暂无主题，请先上传或导入。",
      noPreview: "无预览",
      current: "当前",
      author: "作者",
      version: "版本",
      unknown: "unknown",
      setAsCurrent: "设为当前",
      setting: "切换中...",
      updating: "更新中...",
      update: "更新",
      deleting: "删除中...",
      delete: "删除",
      remoteImportLabel: "Remote Import",
      remoteImportTitle: "远程导入",
      remoteImportDescription: "支持 GitHub 仓库地址或直接 ZIP 地址。可先预览，再确认安装。",
      themeUrlLabel: "主题 URL",
      previewing: "预览中...",
      previewImport: "预览导入",
      importing: "导入中...",
      confirmImport: "确认导入",
      alreadyExists: "已存在同名主题，导入将覆盖",
      notFound: "未发现同名主题",
      loadThemesError: "加载主题列表失败",
      actionError: "主题操作失败",
      themeSetSuccess: (short: string) => `主题已切换为 ${short}`,
      uploadExtError: "仅支持上传 .zip 主题包",
      uploadSuccess: "主题上传成功",
      defaultDeleteError: "默认主题不能删除",
      confirmDelete: (short: string) => `确认删除主题 ${short} 吗？`,
      deleteSuccess: (short: string) => `主题 ${short} 已删除`,
      updateSuccess: (short: string) => `主题 ${short} 已更新`,
      previewImportError: "预览导入主题失败",
      importSuccess: "主题导入成功",
      importError: "导入主题失败",
    }
    : {
      sectionLabel: "Theme Settings",
      title: "Theme Settings",
      description: "Manage theme list, switch, upload, update, delete, and remote import.",
      loadingTitle: "Loading Theme Settings",
      loadingDescription: "Reading theme list and current theme status.",
      currentTheme: "Current Theme",
      themeCount: "Theme Count",
      manageable: "Manageable Config",
      yes: "Yes",
      no: "No",
      themeListTitle: "Theme List",
      themeListDescription: "The default theme cannot be deleted. Updates will use existing URLs in the theme or automatically infer the latest GitHub release.",
      uploadButton: "Upload Theme ZIP",
      manageCurrentThemeLink: "Manage Current Theme Config",
      noThemes: "No themes yet. Please upload or import first.",
      noPreview: "No Preview",
      current: "Active",
      author: "Author",
      version: "Version",
      unknown: "unknown",
      setAsCurrent: "Set as Active",
      setting: "Switching...",
      updating: "Updating...",
      update: "Update",
      deleting: "Deleting...",
      delete: "Delete",
      remoteImportLabel: "Remote Import",
      remoteImportTitle: "Remote Import",
      remoteImportDescription: "Supports GitHub repository URLs or direct ZIP links. Preview before installing.",
      themeUrlLabel: "Theme URL",
      previewing: "Previewing...",
      previewImport: "Preview Import",
      importing: "Importing...",
      confirmImport: "Confirm Import",
      alreadyExists: "A theme with this name already exists. Importing will overwrite it.",
      notFound: "No existing theme with this name.",
      loadThemesError: "Failed to load theme list",
      actionError: "Theme operation failed",
      themeSetSuccess: (short: string) => `Theme switched to ${short}`,
      uploadExtError: "Only .zip theme packages are supported",
      uploadSuccess: "Theme uploaded successfully",
      defaultDeleteError: "Cannot delete the default theme",
      confirmDelete: (short: string) => `Are you sure you want to delete theme ${short}?`,
      deleteSuccess: (short: string) => `Theme ${short} has been deleted`,
      updateSuccess: (short: string) => `Theme ${short} has been updated`,
      previewImportError: "Failed to preview import theme",
      importSuccess: "Theme imported successfully",
      importError: "Failed to import theme",
    };
  const { settings, loading, error, reload } = useSiteSettings();
  const [themes, setThemes] = useState<ThemeInfo[]>([]);
  const [themesLoading, setThemesLoading] = useState(true);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [actionState, setActionState] = useState<string | null>(null);
  const [busyTheme, setBusyTheme] = useState<string | null>(null);
  const [importUrl, setImportUrl] = useState("");
  const [importPreview, setImportPreview] = useState<ThemeImportPreview | null>(null);
  const [previewingImport, setPreviewingImport] = useState(false);
  const [installingImport, setInstallingImport] = useState(false);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const activeThemeShort = settings.theme || "default";

  const activeTheme = useMemo(
    () => themes.find((theme) => theme.short === activeThemeShort) || null,
    [themes, activeThemeShort],
  );

  const canManageActiveTheme = hasManagedConfig(activeTheme);

  const loadThemes = useCallback(async () => {
    setThemesLoading(true);
    setSubmitError(null);

    try {
      const list = await fetchThemes();
      setThemes(Array.isArray(list) ? list : []);
    } catch (cause) {
      setSubmitError(cause instanceof Error ? cause.message : copy.loadThemesError);
    } finally {
      setThemesLoading(false);
    }
  }, [copy.loadThemesError]);

  useEffect(() => {
    void loadThemes();
  }, [loadThemes]);

  async function applySettingsAction(action: () => Promise<void>, successText: string) {
    setSubmitError(null);
    setActionState(null);

    try {
      await action();
      await reload();
      await loadThemes();
      setActionState(successText);
    } catch (cause) {
      setSubmitError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.actionError);
    }
  }

  async function handleSetTheme(short: string) {
    setBusyTheme(short);
    await applySettingsAction(async () => {
      await setTheme(short);
    }, copy.themeSetSuccess(short));
    setBusyTheme(null);
  }

  async function handleUpload(file: File) {
    if (!file.name.toLowerCase().endsWith(".zip")) {
      setSubmitError(copy.uploadExtError);
      return;
    }

    await applySettingsAction(async () => {
      await uploadTheme(file);
    }, copy.uploadSuccess);

    if (uploadInputRef.current) {
      uploadInputRef.current.value = "";
    }
  }

  async function handleDeleteTheme(short: string) {
    if (short === "default") {
      setSubmitError(copy.defaultDeleteError);
      return;
    }

    const confirmed = window.confirm(copy.confirmDelete(short));
    if (!confirmed) {
      return;
    }

    setBusyTheme(short);
    await applySettingsAction(async () => {
      if (activeThemeShort === short) {
        await setTheme("default");
      }
      await deleteTheme(short);
    }, copy.deleteSuccess(short));
    setBusyTheme(null);
  }

  async function handleUpdateTheme(short: string) {
    setBusyTheme(short);
    await applySettingsAction(async () => {
      await updateTheme(short);
    }, copy.updateSuccess(short));
    setBusyTheme(null);
  }

  async function handlePreviewImport() {
    if (!importUrl.trim()) {
      return;
    }

    setPreviewingImport(true);
    setSubmitError(null);
    setActionState(null);

    try {
      const preview = await previewImportTheme(importUrl.trim());
      setImportPreview(preview);
    } catch (cause) {
      setSubmitError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.previewImportError);
      setImportPreview(null);
    } finally {
      setPreviewingImport(false);
    }
  }

  async function handleInstallImport() {
    if (!importUrl.trim()) {
      return;
    }

    setInstallingImport(true);
    setSubmitError(null);
    setActionState(null);

    try {
      await importTheme(importUrl.trim());
      await loadThemes();
      await reload();
      setActionState(copy.importSuccess);
      setImportPreview(null);
      setImportUrl("");
    } catch (cause) {
      setSubmitError(cause instanceof ApiError || cause instanceof Error ? cause.message : copy.importError);
    } finally {
      setInstallingImport(false);
    }
  }

  if (loading || themesLoading) {
    return <LoadingView title={copy.loadingTitle} description={copy.loadingDescription} />;
  }

  return (
    <div className="grid gap-6">
      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader>
          <div className="text-sm font-medium text-primary">{copy.sectionLabel}</div>
          <CardTitle className="mt-2 text-3xl">{copy.title}</CardTitle>
          <CardDescription className="mt-2">{copy.description}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <InfoTile label={copy.currentTheme} value={activeThemeShort} />
          <InfoTile label={copy.themeCount} value={String(themes.length)} />
          <InfoTile label={copy.manageable} value={canManageActiveTheme ? copy.yes : copy.no} />
        </CardContent>
      </Card>

      {error ? <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div> : null}
      {submitError ? <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{submitError}</div> : null}
      {actionState ? <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-600 dark:text-emerald-400">{actionState}</div> : null}

      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <CardTitle className="text-xl">{copy.themeListTitle}</CardTitle>
            <CardDescription>{copy.themeListDescription}</CardDescription>
          </div>
          <div className="grid gap-2 sm:flex sm:flex-wrap">
            <input
              ref={uploadInputRef}
              type="file"
              accept=".zip"
              style={{ display: "none" }}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) {
                  void handleUpload(file);
                }
              }}
            />
            <Button type="button" className="w-full sm:w-auto" onClick={() => uploadInputRef.current?.click()}>
              <Upload className="h-4 w-4" />
              {copy.uploadButton}
            </Button>
            {canManageActiveTheme ? (
              <Button asChild variant="outline" className="w-full sm:w-auto">
                <Link to="/admin/theme_managed">{copy.manageCurrentThemeLink}</Link>
              </Button>
            ) : null}
          </div>
        </CardHeader>
        <CardContent>
          {themes.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border/60 px-4 py-12 text-center text-sm text-muted-foreground">{copy.noThemes}</div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {themes.map((theme) => {
                const active = theme.short === activeThemeShort;
                const preview = themePreviewUrl(theme);
                const busy = busyTheme === theme.short;

                return (
                  <article key={theme.short} className="overflow-hidden rounded-3xl border border-border/60 bg-background/70">
                    <div className="aspect-[16/10] overflow-hidden border-b border-border/60 bg-card">
                      {preview ? (
                        <img className="h-full w-full object-cover" src={preview} alt={theme.name} />
                      ) : theme.short === "default" ? (
                        <div className="flex h-full flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
                          <ImageOff className="h-8 w-8 text-muted-foreground/40" />
                          <span>{copy.noPreview}</span>
                        </div>
                      ) : (
                        <div className="flex h-full items-center justify-center text-sm text-muted-foreground">{copy.noPreview}</div>
                      )}
                    </div>
                    <div className="grid gap-4 p-5">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <strong className="text-foreground">{theme.name || theme.short}</strong>
                          {active ? <Badge>{copy.current}</Badge> : null}
                        </div>
                        <div className="mt-2 text-sm text-muted-foreground">{theme.description || "—"}</div>
                        {theme.short !== "default"
                          ? <div className="mt-2 text-xs text-muted-foreground">{copy.author}：{theme.author || copy.unknown} · {copy.version}：{theme.version || "—"}</div>
                          : null}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {!active ? <Button size="sm" type="button" disabled={busy} onClick={() => void handleSetTheme(theme.short)}>{busy ? copy.setting : copy.setAsCurrent}</Button> : null}
                        {theme.short !== "default" ? <Button variant="outline" size="sm" type="button" disabled={busy} onClick={() => void handleUpdateTheme(theme.short)}>{busy ? copy.updating : copy.update}</Button> : null}
                        {theme.short !== "default" ? <Button variant="outline" size="sm" type="button" disabled={busy} onClick={() => void handleDeleteTheme(theme.short)}>{busy ? copy.deleting : copy.delete}</Button> : null}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="border-border/60 bg-card/70 shadow-sm backdrop-blur">
        <CardHeader>
          <div className="flex items-center gap-2 text-sm font-medium text-primary">
            <CloudDownload className="h-4 w-4" />
            {copy.remoteImportLabel}
          </div>
          <CardTitle className="text-xl">{copy.remoteImportTitle}</CardTitle>
          <CardDescription>{copy.remoteImportDescription}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <label className="grid gap-2 text-sm">
            <span className="font-medium text-muted-foreground">{copy.themeUrlLabel}</span>
            <input className="h-11 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" value={importUrl} onChange={(event) => setImportUrl(event.target.value)} placeholder="https://github.com/owner/repo" />
          </label>
          <div className="grid gap-2 sm:flex sm:flex-wrap sm:justify-end">
            <Button variant="outline" type="button" disabled={previewingImport || installingImport || !importUrl.trim()} onClick={() => void handlePreviewImport()}>{previewingImport ? copy.previewing : copy.previewImport}</Button>
            <Button type="button" disabled={installingImport || previewingImport || !importUrl.trim()} onClick={() => void handleInstallImport()}>{installingImport ? copy.importing : copy.confirmImport}</Button>
          </div>

          {importPreview ? (
            <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
              <div className="text-sm font-semibold text-foreground">{importPreview.theme.name} ({importPreview.theme.short})</div>
              <div className="mt-2 text-sm text-muted-foreground">{copy.author}：{importPreview.theme.author || copy.unknown} · {copy.version}：{importPreview.theme.version || "—"}</div>
              <div className="mt-1 text-sm text-muted-foreground">{importPreview.exists ? copy.alreadyExists : copy.notFound}</div>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
