import {
  asJsonRequest,
  expectArray,
  expectBoolean,
  expectNumber,
  expectRecord,
  expectString,
  optionalBoolean,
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
  // 服务端对敏感字段返回掩码哨兵；原样回传即代表"未修改"。
  secrets_configured?: boolean;
  // 服务端标记哪些字段是凭据（provider 元数据 ∪ 名称启发式），前端据此渲染
  // 密码框与"未修改"占位，覆盖 url / headers 等名称不像密钥的字段。
  masked_fields?: string[];
};

// 第二期：通知渠道规则（多 provider 路由 / 回退 / 升级）。
export type NotificationChannelSource =
  | "offline"
  | "load"
  | "traffic"
  | "expire"
  | "renewal"
  | "subscription"
  | "session"
  | "synthetic"
  | "generic";

export type NotificationChannelRoute = {
  id: number;
  source: NotificationChannelSource | string;
  // 空字符串 = 来源默认链；数字 = 具体规则覆盖（load 任务 id / synthetic 探测 id）。
  rule_id: string;
  enabled: boolean;
  providers: string[];
  escalation_providers: string[];
  escalation_minutes: number;
  cooldown_seconds: number;
  created_at: string | null;
  updated_at: string | null;
};

export type NotificationChannelProvider = {
  name: string;
  configured: boolean;
  has_secrets: boolean;
};

export type NotificationChannelInventory = {
  sources: string[];
  routes: NotificationChannelRoute[];
  providers: NotificationChannelProvider[];
};

export type NotificationChannelInput = {
  rule_id?: string;
  enabled?: boolean;
  providers: string[];
  escalation_providers?: string[];
  escalation_minutes?: number;
  cooldown_seconds?: number;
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
    custom_head: expectString(record.custom_head, "Expected settings.custom_head"),
    custom_body: expectString(record.custom_body, "Expected settings.custom_body"),
    tempory_share_token_active: record.tempory_share_token_active === undefined ? false : expectBoolean(record.tempory_share_token_active, "Expected settings.tempory_share_token_active"),
    tempory_share_token_expire_at: record.tempory_share_token_expire_at === undefined ? 0 : expectNumber(record.tempory_share_token_expire_at, "Expected settings.tempory_share_token_expire_at"),
    auto_discovery_key: optionalString(record.auto_discovery_key) ?? "",
    auto_discovery_key_configured: optionalBoolean(record.auto_discovery_key_configured) ?? false,
    geo_ip_enabled: expectBoolean(record.geo_ip_enabled, "Expected settings.geo_ip_enabled"),
    geo_ip_provider: expectString(record.geo_ip_provider, "Expected settings.geo_ip_provider"),
    geo_ip_allow_external: record.geo_ip_allow_external === undefined ? false : expectBoolean(record.geo_ip_allow_external, "Expected settings.geo_ip_allow_external"),
    allow_external_exchange_rates: record.allow_external_exchange_rates === undefined ? false : expectBoolean(record.allow_external_exchange_rates, "Expected settings.allow_external_exchange_rates"),
    record_enabled: expectBoolean(record.record_enabled, "Expected settings.record_enabled"),
    record_preserve_time: expectNumber(record.record_preserve_time, "Expected settings.record_preserve_time"),
    ping_record_preserve_time: expectNumber(record.ping_record_preserve_time, "Expected settings.ping_record_preserve_time"),
    api_key: optionalString(record.api_key) ?? "",
    api_key_configured: optionalBoolean(record.api_key_configured) ?? false,
    o_auth_enabled: expectBoolean(record.o_auth_enabled, "Expected settings.o_auth_enabled"),
    o_auth_provider: expectString(record.o_auth_provider, "Expected settings.o_auth_provider"),
    disable_password_login: expectBoolean(record.disable_password_login, "Expected settings.disable_password_login"),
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
    secrets_configured: record.secrets_configured === undefined ? undefined : expectBoolean(record.secrets_configured, "Expected message sender secrets_configured"),
    masked_fields: record.masked_fields === undefined || record.masked_fields === null
      ? undefined
      : expectArray(record.masked_fields, "Expected message sender masked fields").map((item) => expectString(item, "Expected masked field name")),
  };
}

function parseNotificationChannelRoute(value: unknown): NotificationChannelRoute {
  const record = expectRecord(value, "Expected notification channel route object");
  return {
    id: expectNumber(record.id, "Expected notification channel route id"),
    source: expectString(record.source, "Expected notification channel route source"),
    rule_id: optionalString(record.rule_id) ?? "",
    enabled: expectBoolean(record.enabled, "Expected notification channel route enabled"),
    providers: expectArray(record.providers, "Expected notification channel route providers").map((item) => expectString(item, "Expected notification provider name")),
    escalation_providers: expectArray(record.escalation_providers, "Expected notification channel escalation providers").map((item) => expectString(item, "Expected escalation provider name")),
    escalation_minutes: expectNumber(record.escalation_minutes, "Expected notification channel escalation minutes"),
    cooldown_seconds: expectNumber(record.cooldown_seconds, "Expected notification channel cooldown seconds"),
    created_at: optionalString(record.created_at) ?? null,
    updated_at: optionalString(record.updated_at) ?? null,
  };
}

function parseNotificationChannelProvider(value: unknown): NotificationChannelProvider {
  const record = expectRecord(value, "Expected notification channel provider object");
  return {
    name: expectString(record.name, "Expected notification channel provider name"),
    configured: expectBoolean(record.configured, "Expected notification channel provider configured"),
    has_secrets: expectBoolean(record.has_secrets, "Expected notification channel provider has_secrets"),
  };
}

function parseNotificationChannelInventory(value: unknown): NotificationChannelInventory {
  const record = expectRecord(value, "Expected notification channel inventory object");
  return {
    sources: expectArray(record.sources, "Expected notification channel sources").map((item) => expectString(item, "Expected notification channel source")),
    routes: (Array.isArray(record.routes) ? record.routes : []).map(parseNotificationChannelRoute),
    providers: expectArray(record.providers, "Expected notification channel providers").map(parseNotificationChannelProvider),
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

export async function fetchNotificationChannels() {
  // review-2026-11-30 P3: include trailing slash to match Gin route group and avoid 301 redirect.
  const response = await requestEnvelope<NotificationChannelInventory>("/api/admin/notification/channels/", {}, parseNotificationChannelInventory);
  return response.data;
}

export async function saveNotificationChannel(source: string, input: NotificationChannelInput) {
  await requestEnvelope<Record<string, unknown>>(
    `/api/admin/notification/channels/${encodeURIComponent(source)}`,
    asJsonRequest(input, { method: "PUT" }),
  );
}

export async function deleteNotificationChannel(source: string, ruleID?: number | string) {
  // 空/缺省 rule_id = 删来源默认链（不带 query，与后端契约一致）；
  // 非空 = 只删该规则覆盖行（?rule_id=<id>）。
  const normalized = String(ruleID ?? "").trim();
  const query = normalized === "" ? "" : `?${new URLSearchParams({ rule_id: normalized }).toString()}`;
  await requestEnvelope<Record<string, unknown>>(
    `/api/admin/notification/channels/${encodeURIComponent(source)}${query}`,
    { method: "DELETE" },
  );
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
