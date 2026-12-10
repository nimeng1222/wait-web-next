export type SiteSettings = {
  theme: string;
  sitename: string;
  description: string;
  allow_cors: boolean;
  private_site: boolean;
  script_domain: string;
  base_scripts_url: string;
  custom_head: string;
  custom_body: string;
  // 分享令牌只存哈希且不回显（review-2026-10-25 D3）：设置接口只返回派生的
  // "是否已生成且未过期"状态，明文仅在创建响应里出现一次。
  tempory_share_token_active?: boolean;
  tempory_share_token_expire_at?: number;
  auto_discovery_key: string;
  auto_discovery_key_configured?: boolean;
  geo_ip_enabled: boolean;
  geo_ip_provider: string;
  geo_ip_allow_external?: boolean;
  allow_external_exchange_rates?: boolean;
  record_enabled: boolean;
  record_preserve_time: number;
  ping_record_preserve_time: number;
  api_key: string;
  api_key_configured?: boolean;
  o_auth_enabled: boolean;
  o_auth_provider: string;
  disable_password_login: boolean;
  notification_enabled: boolean;
  notification_method: string;
  notification_template: string;
  expire_notification_enabled: boolean;
  expire_notification_lead_days: number;
  login_notification: boolean;
  traffic_limit_percentage: number;
  theme_settings?: unknown;
  [key: string]: unknown;
};
