import { useCallback, useEffect, useState } from "react";
import { fetchSiteSettings, updateSiteSettings } from "../api";
import type { SiteSettings } from "../types";

const emptySettings: SiteSettings = {
  theme: "default",
  sitename: "",
  description: "",
  allow_cors: false,
  private_site: false,
  script_domain: "",
  base_scripts_url: "",
  send_ip_addr_to_guest: false,
  custom_head: "",
  custom_body: "",
  tempory_share_token: "",
  tempory_share_token_expire_at: 0,
  auto_discovery_key: "",
  geo_ip_enabled: false,
  geo_ip_provider: "empty",
  record_enabled: false,
  record_preserve_time: 720,
  ping_record_preserve_time: 24,
  nezha_compat_enabled: false,
  nezha_compat_listen: "",
  api_key: "",
  o_auth_enabled: false,
  o_auth_provider: "github",
  disable_password_login: false,
  allow_remote_exec: false,
  allow_terminal_access: false,
  notification_enabled: false,
  notification_method: "none",
  notification_template: "",
  expire_notification_enabled: false,
  expire_notification_lead_days: 7,
  login_notification: false,
  traffic_limit_percentage: 80,
};

export function useSiteSettings() {
  const [settings, setSettings] = useState<SiteSettings>(emptySettings);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const nextSettings = await fetchSiteSettings();
      setSettings({ ...emptySettings, ...nextSettings });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "加载站点设置失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const save = useCallback(async (input: Partial<SiteSettings>) => {
    setSaving(true);
    setError(null);

    try {
      await updateSiteSettings(input);
      await reload();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "保存站点设置失败";
      setError(message);
      throw cause;
    } finally {
      setSaving(false);
    }
  }, [reload]);

  return {
    settings,
    loading,
    error,
    saving,
    reload,
    save,
  };
}
