import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { CloudDownload, ImageOff, Upload } from "lucide-react";

import { ApiError } from "@/shared/utils/http";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/Card";
import { AlertBanner } from "@/shared/ui/AlertBanner";
import { EmptyState } from "@/shared/ui/EmptyState";
import { LoadingView } from "@/shared/ui/LoadingView";
import { StatCardSmall } from "@/shared/ui/StatCard";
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
import { deferEffectTask } from "@/shared/utils/deferredEffect";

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

export function ThemeSettingsPage() {
  const { t } = useLang();
  const copy = {
    sectionLabel: t("themeSettings.sectionLabel"),
    title: t("themeSettings.title"),
    description: t("themeSettings.description"),
    loadingTitle: t("themeSettings.loadingTitle"),
    loadingDescription: t("themeSettings.loadingDescription"),
    currentTheme: t("themeSettings.currentTheme"),
    themeCount: t("themeSettings.themeCount"),
    manageable: t("themeSettings.manageable"),
    yes: t("themeSettings.yes"),
    no: t("themeSettings.no"),
    themeListTitle: t("themeSettings.themeListTitle"),
    themeListDescription: t("themeSettings.themeListDescription"),
    uploadButton: t("themeSettings.uploadButton"),
    manageCurrentThemeLink: t("themeSettings.manageCurrentThemeLink"),
    noThemes: t("themeSettings.noThemes"),
    noPreview: t("themeSettings.noPreview"),
    current: t("themeSettings.current"),
    author: t("themeSettings.author"),
    version: t("themeSettings.version"),
    unknown: t("themeSettings.unknown"),
    setAsCurrent: t("themeSettings.setAsCurrent"),
    setting: t("themeSettings.setting"),
    updating: t("themeSettings.updating"),
    update: t("themeSettings.update"),
    deleting: t("themeSettings.deleting"),
    delete: t("themeSettings.delete"),
    remoteImportLabel: t("themeSettings.remoteImportLabel"),
    remoteImportTitle: t("themeSettings.remoteImportTitle"),
    remoteImportDescription: t("themeSettings.remoteImportDescription"),
    themeUrlLabel: t("themeSettings.themeUrlLabel"),
    previewing: t("themeSettings.previewing"),
    previewImport: t("themeSettings.previewImport"),
    importing: t("themeSettings.importing"),
    confirmImport: t("themeSettings.confirmImport"),
    alreadyExists: t("themeSettings.alreadyExists"),
    notFound: t("themeSettings.notFound"),
    loadThemesError: t("themeSettings.loadThemesError"),
    actionError: t("themeSettings.actionError"),
    themeSetSuccess: (short: string) => t("themeSettings.themeSetSuccess").replace("{short}", short),
    uploadExtError: t("themeSettings.uploadExtError"),
    uploadSuccess: t("themeSettings.uploadSuccess"),
    defaultDeleteError: t("themeSettings.defaultDeleteError"),
    confirmDelete: (short: string) => t("themeSettings.confirmDelete").replace("{short}", short),
    deleteSuccess: (short: string) => t("themeSettings.deleteSuccess").replace("{short}", short),
    updateSuccess: (short: string) => t("themeSettings.updateSuccess").replace("{short}", short),
    previewImportError: t("themeSettings.previewImportError"),
    importSuccess: t("themeSettings.importSuccess"),
    importError: t("themeSettings.importError"),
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
    return deferEffectTask(() => void loadThemes());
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
          <StatCardSmall label={copy.currentTheme} value={activeThemeShort} />
          <StatCardSmall label={copy.themeCount} value={String(themes.length)} />
          <StatCardSmall label={copy.manageable} value={canManageActiveTheme ? copy.yes : copy.no} />
        </CardContent>
      </Card>

      {error ? <AlertBanner variant="error">{error}</AlertBanner> : null}
      {submitError ? <AlertBanner variant="error">{submitError}</AlertBanner> : null}
      {actionState ? <AlertBanner variant="success">{actionState}</AlertBanner> : null}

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
            <EmptyState>{copy.noThemes}</EmptyState>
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
                          ? <div className="mt-2 text-xs text-muted-foreground">{copy.author}: {theme.author || copy.unknown} / {copy.version}: {theme.version || "—"}</div>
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
              <div className="mt-2 text-sm text-muted-foreground">{copy.author}: {importPreview.theme.author || copy.unknown} / {copy.version}: {importPreview.theme.version || "—"}</div>
              <div className="mt-1 text-sm text-muted-foreground">{importPreview.exists ? copy.alreadyExists : copy.notFound}</div>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
