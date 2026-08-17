import {
  asJsonRequest,
  expectArray,
  expectBoolean,
  expectNumber,
  expectRecord,
  expectString,
  optionalString,
  requestEnvelope,
  requestRaw,
} from "@/shared/utils/http";
import type { SiteSettings } from "./types";

export type GeoIpProvider = "empty" | "mmdb" | "ip-api" | "geojs" | "ipinfo";

export type OidcFieldDefinition = {
  name: string;
  required: boolean;
  type: string;
  options: string;
  default: string;
  help: string;
};

export type OidcProviderConfig = {
  name: string;
  addition: string;
};

export type MessageSenderFieldDefinition = {
  name: string;
  required: boolean;
  type: string;
  options: string;
  default: string;
  help: string;
};

export type MessageSenderConfig = {
  name: string;
  addition: string;
};

export type ThemeInfo = {
  name: string;
  short: string;
  description: string;
  version: string;
  author: string;
  url: string;
  preview: string;
  configuration?: {
    type?: string;
    icon?: string;
    name?: unknown;
    data?: unknown;
  };
};

export type ThemeImportPreview = {
  theme: ThemeInfo;
  exists: boolean;
};

export type TemporaryShareToken = {
  tempory_share_token: string;
  tempory_share_token_expire_at: number;
};

export type OfflineNotificationRecord = {
  client: string;
  enable: boolean;
  grace_period: number;
  last_notified: string;
};

export type LoadNotificationMetric = "cpu" | "ram" | "disk" | "net_in" | "net_out";

export type LoadNotificationRecord = {
  id: number;
  name: string;
  clients: string[];
  metric: LoadNotificationMetric | string;
  threshold: number;
  ratio: number;
  interval: number;
  last_notified: string;
};

function parseStringArray(value: unknown, message: string) {
  return expectArray(value, message).map((item) => expectString(item, message));
}

function parseSiteSettings(value: unknown): SiteSettings {
  const record = expectRecord(value, "Expected site settings object");
  return {
    ...record,
    theme: expectString(record.theme, "Expected settings.theme"),
    sitename: expectString(record.sitename, "Expected settings.sitename"),
    description: expectString(record.description, "Expected settings.description"),
    allow_cors: expectBoolean(record.allow_cors, "Expected settings.allow_cors"),
    private_site: expectBoolean(record.private_site, "Expected settings.private_site"),
    script_domain: expectString(record.script_domain, "Expected settings.script_domain"),
    base_scripts_url: expectString(record.base_scripts_url, "Expected settings.base_scripts_url"),
    send_ip_addr_to_guest: expectBoolean(record.send_ip_addr_to_guest, "Expected settings.send_ip_addr_to_guest"),
    custom_head: expectString(record.custom_head, "Expected settings.custom_head"),
    custom_body: expectString(record.custom_body, "Expected settings.custom_body"),
    tempory_share_token: optionalString(record.tempory_share_token),
    tempory_share_token_expire_at: record.tempory_share_token_expire_at === undefined ? 0 : expectNumber(record.tempory_share_token_expire_at, "Expected settings.tempory_share_token_expire_at"),
    auto_discovery_key: expectString(record.auto_discovery_key, "Expected settings.auto_discovery_key"),
    geo_ip_enabled: expectBoolean(record.geo_ip_enabled, "Expected settings.geo_ip_enabled"),
    geo_ip_provider: expectString(record.geo_ip_provider, "Expected settings.geo_ip_provider"),
    record_enabled: expectBoolean(record.record_enabled, "Expected settings.record_enabled"),
    record_preserve_time: expectNumber(record.record_preserve_time, "Expected settings.record_preserve_time"),
    ping_record_preserve_time: expectNumber(record.ping_record_preserve_time, "Expected settings.ping_record_preserve_time"),
    nezha_compat_enabled: expectBoolean(record.nezha_compat_enabled, "Expected settings.nezha_compat_enabled"),
    nezha_compat_listen: expectString(record.nezha_compat_listen, "Expected settings.nezha_compat_listen"),
    api_key: expectString(record.api_key, "Expected settings.api_key"),
    o_auth_enabled: expectBoolean(record.o_auth_enabled, "Expected settings.o_auth_enabled"),
    o_auth_provider: expectString(record.o_auth_provider, "Expected settings.o_auth_provider"),
    disable_password_login: expectBoolean(record.disable_password_login, "Expected settings.disable_password_login"),
    allow_remote_exec: expectBoolean(record.allow_remote_exec, "Expected settings.allow_remote_exec"),
    allow_terminal_access: expectBoolean(record.allow_terminal_access, "Expected settings.allow_terminal_access"),
    notification_enabled: expectBoolean(record.notification_enabled, "Expected settings.notification_enabled"),
    notification_method: expectString(record.notification_method, "Expected settings.notification_method"),
    notification_template: expectString(record.notification_template, "Expected settings.notification_template"),
    expire_notification_enabled: expectBoolean(record.expire_notification_enabled, "Expected settings.expire_notification_enabled"),
    expire_notification_lead_days: expectNumber(record.expire_notification_lead_days, "Expected settings.expire_notification_lead_days"),
    login_notification: expectBoolean(record.login_notification, "Expected settings.login_notification"),
    traffic_limit_percentage: expectNumber(record.traffic_limit_percentage, "Expected settings.traffic_limit_percentage"),
    theme_settings: record.theme_settings,
  };
}

function parseTemporaryShareToken(value: unknown): TemporaryShareToken {
  const record = expectRecord(value, "Expected temporary share token object");
  return {
    tempory_share_token: expectString(record.tempory_share_token, "Expected temporary share token"),
    tempory_share_token_expire_at: expectNumber(record.tempory_share_token_expire_at, "Expected temporary share token expiry"),
  };
}

function parseOidcFieldDefinition(value: unknown): OidcFieldDefinition {
  const record = expectRecord(value, "Expected OIDC field definition object");
  return {
    name: expectString(record.name, "Expected oidc field name"),
    required: expectBoolean(record.required, "Expected oidc field required"),
    type: expectString(record.type, "Expected oidc field type"),
    options: expectString(record.options, "Expected oidc field options"),
    default: expectString(record.default, "Expected oidc field default"),
    help: expectString(record.help, "Expected oidc field help"),
  };
}

function parseOidcProviderDefinitions(value: unknown) {
  const record = expectRecord(value, "Expected OIDC provider definition map");
  return Object.fromEntries(
    Object.entries(record).map(([key, entry]) => [key, expectArray(entry, `Expected OIDC definitions for ${key}`).map(parseOidcFieldDefinition)]),
  ) as Record<string, OidcFieldDefinition[]>;
}

function parseOidcProviderConfig(value: unknown): OidcProviderConfig {
  const record = expectRecord(value, "Expected OIDC provider config object");
  return {
    name: expectString(record.name, "Expected OIDC provider name"),
    addition: expectString(record.addition, "Expected OIDC provider addition"),
  };
}

function parseMessageSenderFieldDefinition(value: unknown): MessageSenderFieldDefinition {
  const record = expectRecord(value, "Expected message sender field definition object");
  return {
    name: expectString(record.name, "Expected message sender field name"),
    required: expectBoolean(record.required, "Expected message sender field required"),
    type: expectString(record.type, "Expected message sender field type"),
    options: expectString(record.options, "Expected message sender field options"),
    default: expectString(record.default, "Expected message sender field default"),
    help: expectString(record.help, "Expected message sender field help"),
  };
}

function parseMessageSenderDefinitions(value: unknown) {
  const record = expectRecord(value, "Expected message sender definition map");
  return Object.fromEntries(
    Object.entries(record).map(([key, entry]) => [
      key,
      (entry === null ? [] : expectArray(entry, `Expected message sender definitions for ${key}`)).map(parseMessageSenderFieldDefinition),
    ]),
  ) as Record<string, MessageSenderFieldDefinition[]>;
}

function parseMessageSenderConfig(value: unknown): MessageSenderConfig {
  const record = expectRecord(value, "Expected message sender config object");
  return {
    name: expectString(record.name, "Expected message sender name"),
    addition: expectString(record.addition, "Expected message sender addition"),
  };
}

function parseThemeInfo(value: unknown): ThemeInfo {
  const record = expectRecord(value, "Expected theme info object");
  const configuration = record.configuration === undefined ? undefined : expectRecord(record.configuration, "Expected theme configuration object");
  return {
    name: expectString(record.name, "Expected theme name"),
    short: expectString(record.short, "Expected theme short"),
    description: expectString(record.description, "Expected theme description"),
    version: expectString(record.version, "Expected theme version"),
    author: expectString(record.author, "Expected theme author"),
    url: expectString(record.url, "Expected theme url"),
    preview: expectString(record.preview, "Expected theme preview"),
    configuration: configuration
      ? {
        type: optionalString(configuration.type),
        icon: optionalString(configuration.icon),
        name: configuration.name,
        data: configuration.data,
      }
      : undefined,
  };
}

function parseThemeImportPreview(value: unknown): ThemeImportPreview {
  const record = expectRecord(value, "Expected theme import preview object");
  return {
    theme: parseThemeInfo(record.theme),
    exists: expectBoolean(record.exists, "Expected theme import preview exists flag"),
  };
}

function parseOfflineNotificationRecord(value: unknown): OfflineNotificationRecord {
  const record = expectRecord(value, "Expected offline notification object");
  return {
    client: expectString(record.client, "Expected offline notification client"),
    enable: expectBoolean(record.enable, "Expected offline notification enable"),
    grace_period: expectNumber(record.grace_period, "Expected offline notification grace period"),
    last_notified: expectString(record.last_notified, "Expected offline notification last_notified"),
  };
}

function parseLoadNotificationRecord(value: unknown): LoadNotificationRecord {
  const record = expectRecord(value, "Expected load notification object");
  return {
    id: expectNumber(record.id, "Expected load notification id"),
    name: expectString(record.name, "Expected load notification name"),
    clients: parseStringArray(record.clients, "Expected load notification clients array"),
    metric: expectString(record.metric, "Expected load notification metric"),
    threshold: expectNumber(record.threshold, "Expected load notification threshold"),
    ratio: expectNumber(record.ratio, "Expected load notification ratio"),
    interval: expectNumber(record.interval, "Expected load notification interval"),
    last_notified: expectString(record.last_notified, "Expected load notification last_notified"),
  };
}

export async function fetchSiteSettings(signal?: AbortSignal) {
  const response = await requestEnvelope<SiteSettings>("/api/admin/settings/", { signal }, parseSiteSettings);
  return response.data;
}

export async function updateSiteSettings(input: Partial<SiteSettings>) {
  await requestEnvelope<Record<string, unknown>>(
    "/api/admin/settings/",
    asJsonRequest(input, { method: "POST" }),
  );
}

export async function generateTemporaryShareToken(expiresInSeconds: number) {
  const response = await requestEnvelope<TemporaryShareToken>(
    "/api/admin/settings/share-token",
    asJsonRequest({ expires_in_seconds: expiresInSeconds }, { method: "POST" }),
    parseTemporaryShareToken,
  );
  return response.data;
}

export async function revokeTemporaryShareToken() {
  await requestEnvelope<Record<string, unknown>>(
    "/api/admin/settings/share-token",
    { method: "DELETE" },
  );
}

export async function updateGeoIpDatabase() {
  await requestEnvelope<Record<string, unknown>>("/api/admin/update/mmdb", { method: "POST" });
}

export async function testGeoIp(ip: string) {
  const search = new URLSearchParams();

  if (ip.trim()) {
    search.set("ip", ip.trim());
  }

  const response = await requestEnvelope<unknown>(`/api/admin/test/geoip?${search.toString()}`);
  return response.data;
}

export async function fetchOidcProviderDefinitions() {
  const response = await requestEnvelope<Record<string, OidcFieldDefinition[]>>("/api/admin/settings/oidc", {}, parseOidcProviderDefinitions);
  return response.data;
}

export async function fetchOidcProviderConfig(provider: string) {
  const search = new URLSearchParams({ provider });
  const response = await requestEnvelope<OidcProviderConfig>(`/api/admin/settings/oidc?${search.toString()}`, {}, parseOidcProviderConfig);
  return response.data;
}

export async function saveOidcProviderConfig(input: OidcProviderConfig) {
  await requestEnvelope<Record<string, unknown>>("/api/admin/settings/oidc", asJsonRequest(input, { method: "POST" }));
}

export async function fetchMessageSenderDefinitions() {
  const response = await requestEnvelope<Record<string, MessageSenderFieldDefinition[]>>("/api/admin/settings/message-sender", {}, parseMessageSenderDefinitions);
  return response.data;
}

export async function fetchMessageSenderConfig(provider: string) {
  const search = new URLSearchParams({ provider });
  const response = await requestEnvelope<MessageSenderConfig>(`/api/admin/settings/message-sender?${search.toString()}`, {}, parseMessageSenderConfig);
  return response.data;
}

export async function saveMessageSenderConfig(input: MessageSenderConfig) {
  await requestEnvelope<Record<string, unknown>>("/api/admin/settings/message-sender", asJsonRequest(input, { method: "POST" }));
}

export async function sendNotificationTestMessage() {
  await requestEnvelope<Record<string, unknown>>("/api/admin/test/sendMessage", { method: "POST" });
}

export async function fetchThemes() {
  const response = await requestEnvelope<ThemeInfo[]>("/api/admin/theme/list", {}, (value) => expectArray(value, "Expected theme list").map(parseThemeInfo));
  return response.data ?? [];
}

export async function setTheme(theme: string) {
  await requestEnvelope<Record<string, unknown>>("/api/admin/theme/set", asJsonRequest({ theme }, { method: "POST" }));
}

export async function uploadTheme(file: File) {
  const form = new FormData();
  form.append("file", file);
  await requestRaw("/api/admin/theme/upload", { method: "PUT", body: form });
}

export async function deleteTheme(short: string) {
  await requestEnvelope<Record<string, unknown>>("/api/admin/theme/delete", asJsonRequest({ short }, { method: "POST" }));
}

export async function updateTheme(short: string) {
  await requestEnvelope<Record<string, unknown>>("/api/admin/theme/update", asJsonRequest({ short }, { method: "POST" }));
}

export async function previewImportTheme(url: string) {
  const response = await requestEnvelope<ThemeImportPreview>("/api/admin/theme/import?preview=true", asJsonRequest({ url }, { method: "POST" }), parseThemeImportPreview);
  return response.data;
}

export async function importTheme(url: string) {
  await requestEnvelope<Record<string, unknown>>("/api/admin/theme/import", asJsonRequest({ url }, { method: "POST" }));
}

export async function fetchOfflineNotifications() {
  const response = await requestEnvelope<OfflineNotificationRecord[]>("/api/admin/notification/offline", {}, (value) => expectArray(value, "Expected offline notification list").map(parseOfflineNotificationRecord));
  return response.data ?? [];
}

export async function editOfflineNotifications(input: Array<{ client: string; enable: boolean; grace_period: number }>) {
  await requestEnvelope<Record<string, unknown>>("/api/admin/notification/offline/edit", asJsonRequest(input, { method: "POST" }));
}

export async function fetchLoadNotifications() {
  const response = await requestEnvelope<LoadNotificationRecord[]>("/api/admin/notification/load/", {}, (value) => expectArray(value, "Expected load notification list").map(parseLoadNotificationRecord));
  return response.data ?? [];
}

export async function addLoadNotification(input: {
  clients: string[];
  name: string;
  metric: LoadNotificationMetric | string;
  threshold: number;
  ratio: number;
  interval: number;
}) {
  await requestEnvelope<Record<string, unknown>>("/api/admin/notification/load/add", asJsonRequest(input, { method: "POST" }));
}

export async function editLoadNotifications(input: LoadNotificationRecord[]) {
  await requestEnvelope<Record<string, unknown>>(
    "/api/admin/notification/load/edit",
    asJsonRequest({ notifications: input }, { method: "POST" }),
  );
}

export async function deleteLoadNotifications(ids: number[]) {
  await requestEnvelope<Record<string, unknown>>("/api/admin/notification/load/delete", asJsonRequest({ id: ids }, { method: "POST" }));
}
