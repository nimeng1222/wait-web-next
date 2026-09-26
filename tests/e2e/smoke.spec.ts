import { expect, test, type Page, type Route } from '@playwright/test';

type PublicInfoOverride = Partial<typeof basePublicInfo>;
type SiteSettingsOverride = Partial<typeof baseSiteSettings>;

type RpcMethodResultMap = {
  'common:getNodes'?: Record<string, Record<string, unknown>>;
  'common:getNodesLatestStatus'?: Record<string, Record<string, unknown>>;
};

const basePublicInfo = {
  sitename: 'Wait Monitor',
  private_site: false,
  disable_password_login: false,
  oauth_enable: false,
  oauth_provider: 'github',
  allow_cors: false,
  description: 'desc',
  theme: 'default',
  ping_record_preserve_time: 24,
  record_enabled: true,
  record_preserve_time: 720,
  custom_body: '',
  custom_head: '',
  theme_settings: {},
};

const baseSiteSettings = {
  sitename: 'Wait Monitor',
  description: 'desc',
  script_domain: '',
  allow_cors: false,
  private_site: false,
  send_ip_addr_to_guest: false,
  custom_head: '',
  custom_body: '',
  tempory_share_token: '',
  tempory_share_token_expire_at: 0,
  auto_discovery_key: '',
  geo_ip_enabled: false,
  geo_ip_provider: 'empty',
  record_enabled: true,
  record_preserve_time: 720,
  ping_record_preserve_time: 24,
  nezha_compat_enabled: false,
  nezha_compat_listen: '',
  api_key: '',
  o_auth_enabled: false,
  o_auth_provider: 'github',
  disable_password_login: false,
  allow_remote_exec: false,
  allow_terminal_access: false,
  notification_enabled: false,
  notification_method: 'none',
  notification_template: '',
  expire_notification_enabled: false,
  expire_notification_lead_days: 7,
  login_notification: false,
  traffic_limit_percentage: 80,
  base_scripts_url: '',
  theme: 'default',
  theme_settings: {},
};

const adminClients = [
  {
    uuid: 'client-alpha-uuid',
    name: 'Alpha Node',
    cpu_name: 'AMD EPYC',
    virtualization: 'KVM',
    arch: 'x86_64',
    cpu_cores: 4,
    os: 'Debian 12',
    gpu_name: 'None',
    ipv4: '203.0.113.10',
    ipv6: '',
    region: 'Tokyo',
    mem_total: 8 * 1024 ** 3,
    swap_total: 2 * 1024 ** 3,
    disk_total: 120 * 1024 ** 3,
    version: 'v1.2.3',
    weight: 1,
    price: 12.5,
    remark: 'alpha private remark',
    public_remark: 'Alpha public detail note',
    group: 'prod',
    billing_cycle: 30,
    currency: '$',
    purchase_date: '2026-01-01T00:00:00Z',
    expired_at: '2026-02-01T00:00:00Z',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-02T00:00:00Z',
    tags: '',
    traffic_limit: 0,
    traffic_limit_type: 'sum',
  },
  {
    uuid: 'client-beta-uuid',
    name: 'Beta Node',
    cpu_name: 'Intel Xeon',
    virtualization: 'VMware',
    arch: 'arm64',
    cpu_cores: 8,
    os: 'Ubuntu 24.04',
    gpu_name: 'NVIDIA T4',
    ipv4: '203.0.113.11',
    ipv6: '2001:db8::11',
    region: 'Singapore',
    mem_total: 16 * 1024 ** 3,
    swap_total: 4 * 1024 ** 3,
    disk_total: 240 * 1024 ** 3,
    version: 'v2.0.0',
    weight: 2,
    price: 0,
    remark: 'beta private remark',
    public_remark: 'Beta public detail note',
    group: 'staging',
    billing_cycle: 90,
    currency: '$',
    purchase_date: '2026-02-10T00:00:00Z',
    expired_at: '2026-05-10T00:00:00Z',
    created_at: '2026-02-10T00:00:00Z',
    updated_at: '2026-02-11T00:00:00Z',
    tags: '',
    traffic_limit: 100 * 1024 ** 3,
    traffic_limit_type: 'sum',
  },
] as const;

const rpcNodeDirectory = Object.fromEntries(
  adminClients.map((client) => [
    client.uuid,
    {
      uuid: client.uuid,
      name: client.name,
      cpu_name: client.cpu_name,
      virtualization: client.virtualization,
      arch: client.arch,
      cpu_cores: client.cpu_cores,
      os: client.os,
      kernel_version: '6.8.0',
      gpu_name: client.gpu_name,
      region: client.region,
      mem_total: client.mem_total,
      swap_total: client.swap_total,
      disk_total: client.disk_total,
      version: client.version,
      weight: client.weight,
      price: client.price,
      tags: client.tags,
      billing_cycle: client.billing_cycle,
      currency: client.currency,
      group: client.group,
      public_remark: client.public_remark,
      traffic_limit: client.traffic_limit,
      traffic_limit_type: client.traffic_limit_type,
      expired_at: client.expired_at,
      created_at: client.created_at,
      updated_at: client.updated_at,
      ipv4: client.ipv4,
      ipv6: client.ipv6,
    },
  ]),
);

function envelope<T>(data: T) {
  return {
    status: 'success',
    data,
  };
}

function createPublicInfo(overrides: PublicInfoOverride = {}) {
  return {
    ...basePublicInfo,
    ...overrides,
  };
}

function createSiteSettings(overrides: SiteSettingsOverride = {}) {
  return {
    ...baseSiteSettings,
    ...overrides,
  };
}

async function mockPublicInfo(page: Page, overrides: PublicInfoOverride = {}) {
  await page.route('**/api/public', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(envelope(createPublicInfo(overrides))),
    });
  });
}

async function mockSession(page: Page, session: Record<string, unknown>) {
  await page.route('**/api/me', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(session),
    });
  });
}

async function mockSiteSettings(
  page: Page,
  options: {
    overrides?: SiteSettingsOverride;
    onPost?: (route: Route) => Promise<void>;
    onShareToken?: (route: Route, settings: ReturnType<typeof createSiteSettings>) => Promise<void>;
  } = {},
) {
  const settings = createSiteSettings(options.overrides);

  if (options.onShareToken) {
    await page.route('**/api/admin/settings/share-token', async (route) => {
      await options.onShareToken?.(route, settings);
    });
  }

  await page.route('**/api/admin/settings/', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(envelope(settings)),
      });
      return;
    }

    if (options.onPost) {
      await options.onPost(route);
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(envelope({})),
    });
  });
}

async function mockAdminClientList(page: Page, clients = adminClients) {
  await page.route('**/api/admin/client/list*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: {
        'X-Page': '1',
        'X-Limit': String(clients.length),
        'X-Total-Count': String(clients.length),
        'X-Total-Unfiltered-Count': String(clients.length),
      },
      body: JSON.stringify(clients),
    });
  });
}

async function mockRpc(page: Page, results: RpcMethodResultMap = {}) {
  await page.route('**/api/rpc2', async (route) => {
    const request = route.request();
    if (request.method() !== 'POST') {
      await route.fulfill({ status: 405, body: 'Method Not Allowed' });
      return;
    }

    const payload = request.postDataJSON() as { id?: string | number | null; method?: string };
    const method = payload.method ?? '';
    const result = results[method as keyof RpcMethodResultMap] ?? {};

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: payload.id ?? null,
        result,
      }),
    });
  });
}

async function mockAuditLogs(page: Page, logs: Array<Record<string, unknown>> = []) {
  await page.route('**/api/admin/logs*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(envelope({ logs, total: logs.length })),
    });
  });
}

async function mockExecHistory(page: Page, tasks: Array<Record<string, unknown>> = []) {
  await page.route('**/api/admin/task/all*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(envelope(tasks)),
    });
  });
}

async function mockMonitoringBase(page: Page) {
  await page.route('**/api/admin/monitoring/checks', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(envelope([])) });
  });
  await page.route('**/api/admin/monitoring/maintenance', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(envelope([])) });
  });
}

function openAICheck(id: number, model: string) {
  return {
    id,
    model,
    enabled: true,
    status: 'pending',
    success: false,
    latency_ms: 0,
    message: '',
    last_checked_at: null,
  };
}

test.describe('wait-web-next smoke', () => {
  test('opens service health details from the home page on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await mockPublicInfo(page);
    await mockSession(page, { logged_in: true, username: 'admin' });
    await mockRpc(page);
    await page.route('**/api/public/incidents/summary', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(envelope({ open: 1, critical: 1, warning: 0, info: 0, last_resolved_at: null })),
      });
    });
    await page.route('**/api/admin/monitoring/incidents?status=open', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(envelope([{
          id: 7,
          fingerprint: 'synthetic:7',
          source_type: 'synthetic',
          source_id: '7',
          rule_id: 'availability',
          resource_type: 'check',
          resource_id: '7',
          node_uuid: '',
          title: 'Checkout API unavailable',
          message: 'unexpected HTTP status 503',
          severity: 'critical',
          status: 'open',
          first_seen_at: '2026-08-13T00:00:00Z',
          last_seen_at: '2026-08-13T00:01:00Z',
          acknowledged_at: null,
          acknowledged_by: '',
          muted_at: null,
          muted_until: null,
          muted_by: '',
          mute_mode: '',
          resolved_at: null,
          occurrence_count: 2,
          notification_count: 1,
          last_notified_at: '2026-08-13T00:01:00Z',
          notification_sent: true,
          suppressed: false,
        }])),
      });
    });

    await page.goto('/');
    await page.getByRole('button', { name: /查看服务健康详情|View service health details/i }).click();

    const dialog = page.getByRole('dialog', { name: /服务健康详情|Service health details/i });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/Checkout API 不可用|Checkout API unavailable/i)).toBeVisible();
    await expect(dialog.getByText('unexpected HTTP status 503')).toBeVisible();
    await expect(dialog.getByRole('link', { name: /打开完整事件中心|Open incident center/i })).toBeVisible();
    expect(await dialog.evaluate((element) => element.getBoundingClientRect().width <= window.innerWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });

  test('hides API status from signed-out visitors', async ({ page }) => {
    await mockPublicInfo(page);
    await mockSession(page, { logged_in: false, username: 'Guest' });
    await mockRpc(page);

    await page.goto('/');

    await expect(page.getByRole('button', { name: /API 状态|API Status/i })).toHaveCount(0);
  });

  test('shows the read-only API status dialog to signed-in users', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await mockPublicInfo(page);
    await mockSession(page, { logged_in: true, username: 'admin' });
    await mockRpc(page);
    await page.route('**/api/admin/monitoring/openai/status', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(envelope({
          generated_at: '2026-08-09T12:00:00Z',
          relays: [{
            id: 1,
            name: 'Tokyo Relay',
            enabled: true,
            models: [{
              ...openAICheck(11, 'gpt-4o-mini'),
              status: 'healthy',
              success: true,
              latency_ms: 428,
              message: 'API request succeeded',
              last_checked_at: '2026-08-09T11:59:30Z',
              last_http_status: 200,
              availability_24h: 99.8,
              availability_7d: 99.5,
              p95_latency_24h: 620,
              samples_24h: 288,
              samples_7d: 2016,
              recent_results: [{ checked_at: '2026-08-09T11:59:30Z', status: 'healthy', success: true, latency_ms: 428, http_status: 200 }],
            }],
          }],
        })),
      });
    });

    await page.goto('/');
    await page.getByRole('button', { name: /API 状态|API Status/i }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: /API 状态|API Status/i })).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'Tokyo Relay', exact: true })).toBeVisible();
    await expect(dialog.getByText('gpt-4o-mini').first()).toBeVisible();
    await expect(dialog.getByText('99.8%')).toBeVisible();
    await expect(dialog.getByText(/relay\.example|sk-super-secret/i)).toHaveCount(0);
    await expect(dialog.getByText(/Base URL|API Key/i)).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });

  test('creates, edits, and deletes an OpenAI-compatible relay', async ({ page }) => {
    await mockPublicInfo(page);
    await mockSession(page, { logged_in: true, username: 'admin' });
    await mockSiteSettings(page);
    await mockRpc(page);
    await mockMonitoringBase(page);

    let relays: Array<Record<string, unknown>> = [];
    const submitted: Array<Record<string, unknown>> = [];
    await page.route(/\/api\/admin\/monitoring\/openai\/relays(?:\/.*)?$/, async (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      if (request.method() === 'GET') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(envelope(relays)) });
        return;
      }
      const payload = request.postDataJSON() as Record<string, unknown>;
      submitted.push(payload);
      if (path.endsWith('/delete')) {
        relays = [];
      } else if (path.endsWith('/1')) {
        const current = relays[0];
        relays = [{ ...current, name: payload.name, base_url: payload.base_url, notification_enabled: payload.notification_enabled, checks: current.checks }];
      } else {
        relays = [{
          id: 1,
          name: payload.name,
          base_url: payload.base_url,
          api_key_configured: true,
          interval_seconds: payload.interval_seconds,
          timeout_seconds: payload.timeout_seconds,
          latency_threshold_ms: payload.latency_threshold_ms,
          failure_threshold: payload.failure_threshold,
          recovery_threshold: payload.recovery_threshold,
          cooldown_seconds: payload.cooldown_seconds,
          notification_enabled: payload.notification_enabled,
          enabled: payload.enabled,
          checks: (payload.models as string[]).map((model, index) => openAICheck(100 + index, model)),
        }];
      }
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(envelope(path.endsWith('/delete') || path.endsWith('/1') ? null : { id: 1 })) });
    });

    await page.goto('/admin/monitoring');
    await page.getByRole('button', { name: /API 模型|API Models/i }).click();
    await page.getByRole('button', { name: /新增中转站|Add Relay/i }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel(/中转站名称|Relay name/i).fill('Tokyo Relay');
    await dialog.getByLabel('Base URL').fill('https://relay.example/v1');
    await dialog.getByLabel(/^API Key$/i).fill('sk-super-secret');
    await dialog.getByPlaceholder('gpt-4o-mini').fill('gpt-4o-mini');
    await dialog.getByRole('button', { name: /保存|Save/i }).click();

    await expect(page.getByText('Tokyo Relay')).toBeVisible();
    expect(submitted[0]).toMatchObject({ name: 'Tokyo Relay', base_url: 'https://relay.example/v1', api_key: 'sk-super-secret', models: ['gpt-4o-mini'], notification_enabled: true });

    await page.getByRole('button', { name: /编辑|Edit/i }).last().click();
    const editDialog = page.getByRole('dialog');
    await editDialog.getByLabel(/中转站名称|Relay name/i).fill('Tokyo Relay 2');
    await editDialog.getByLabel(/发送通知|Send notifications/i).uncheck();
    await editDialog.getByRole('button', { name: /保存|Save/i }).click();
    await expect(page.getByText('Tokyo Relay 2')).toBeVisible();
    expect(submitted[1]).toMatchObject({ name: 'Tokyo Relay 2', api_key: '', notification_enabled: false });

    page.once('dialog', (confirmation) => confirmation.accept());
    await page.getByRole('button', { name: /删除|Delete/i }).last().click();
    await expect(page.getByText(/尚未配置 OpenAI 兼容中转站|No OpenAI-compatible relays/i)).toBeVisible();
  });

  test('reviews, acknowledges, and mutes an incident on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await mockPublicInfo(page);
    await mockSession(page, { logged_in: true, username: 'admin' });
    await mockSiteSettings(page);
    await mockRpc(page);

    const incident = {
      id: 1,
      fingerprint: 'synthetic:7',
      source_type: 'synthetic',
      source_id: '7',
      rule_id: '7',
      resource_type: 'check',
      resource_id: '7',
      node_uuid: '',
      title: 'Checkout API unavailable',
      message: 'unexpected HTTP status 503',
      severity: 'critical',
      status: 'open',
      first_seen_at: '2026-08-13T00:00:00Z',
      last_seen_at: '2026-08-13T00:01:00Z',
      acknowledged_at: null as string | null,
      acknowledged_by: '',
      muted_at: null as string | null,
      muted_until: null as string | null,
      muted_by: '',
      mute_mode: '',
      resolved_at: null,
      occurrence_count: 2,
      notification_count: 1,
      last_notified_at: '2026-08-13T00:01:00Z',
      notification_sent: true,
      suppressed: false,
    };
    const events = [{
      id: 1,
      incident_id: 1,
      type: 'opened',
      actor_uuid: '',
      message: incident.message,
      created_at: incident.first_seen_at,
    }];

    await page.route(/\/api\/admin\/monitoring\/incidents(?:\/.*|\?.*)?$/, async (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      if (path.endsWith('/summary')) {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(envelope({ open: 1, critical: 1, warning: 0, info: 0, last_resolved_at: null, by_source: { synthetic: 1 } })) });
        return;
      }
      if (path.endsWith('/acknowledge')) {
        incident.acknowledged_at = '2026-08-13T00:02:00Z';
        incident.acknowledged_by = 'admin';
        events.push({ id: 2, incident_id: 1, type: 'acknowledged', actor_uuid: 'admin', message: 'Incident acknowledged', created_at: incident.acknowledged_at });
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(envelope(null)) });
        return;
      }
      if (path.endsWith('/mute')) {
        incident.muted_at = '2026-08-13T00:03:00Z';
        incident.muted_by = 'admin';
        incident.mute_mode = 'until_recovery';
        events.push({ id: 3, incident_id: 1, type: 'muted', actor_uuid: 'admin', message: 'Notifications muted until recovery', created_at: incident.muted_at });
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(envelope(null)) });
        return;
      }
      if (path.endsWith('/unmute')) {
        incident.muted_at = null;
        incident.muted_by = '';
        incident.mute_mode = '';
        events.push({ id: 4, incident_id: 1, type: 'unmuted', actor_uuid: 'admin', message: 'Notifications resumed', created_at: '2026-08-13T00:04:00Z' });
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(envelope(null)) });
        return;
      }
      if (path.endsWith('/1')) {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(envelope({ incident, events })) });
        return;
      }
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(envelope([incident])) });
    });

    await page.goto('/admin/incidents');
    await expect(page.getByRole('heading', { name: /故障事件中心|Incident Center/i })).toBeVisible();
    await expect(page.getByText(/1 个进行中|1 active/i)).toBeVisible();
    await page.getByRole('button', { name: /Checkout API 不可用|Checkout API unavailable/i }).first().click();
    const detailDialog = page.getByRole('dialog');
    await expect(detailDialog.getByText(/故障创建|Incident opened/i)).toBeVisible();
    expect(await detailDialog.evaluate((element) => element.getBoundingClientRect().width <= window.innerWidth)).toBe(true);
    await detailDialog.getByRole('button', { name: /关闭|Close/i }).click();

    await page.getByRole('button', { name: /确认|Acknowledge/i }).click();
    await expect(page.getByRole('button', { name: /确认|Acknowledge/i })).toHaveCount(0);
    await page.getByRole('button', { name: /^静默$|^Mute$/i }).click();
    await page.getByRole('dialog').getByRole('button', { name: /直到恢复|Until recovery/i }).click();
    await expect(page.getByText(/已静默|Muted/i).first()).toBeVisible();
    await page.getByRole('button', { name: /取消静默|Unmute/i }).click();
    await expect(page.getByText(/已静默|Muted/i)).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });

  test('shows login card on private site and supports language toggle', async ({ page }) => {
    await mockPublicInfo(page, { private_site: true });
    await mockSession(page, { logged_in: false, username: 'Guest' });

    await page.goto('/');

    await expect(page.getByRole('heading', { name: /私有站点|Private site/i })).toBeVisible();
    await expect(page.getByLabel(/用户名|Username/i)).toBeVisible();

    await page.getByRole('button', { name: /Switch language|切换语言/i }).click();
    await expect(page.getByRole('heading', { name: /Private site/i })).toBeVisible();
  });

  test('surfaces invalid credential errors on login', async ({ page }) => {
    await mockPublicInfo(page, { private_site: true });
    await mockSession(page, { logged_in: false, username: 'Guest' });
    await page.route('**/api/login', async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Invalid username or password' }),
      });
    });

    await page.goto('/');

    await page.getByLabel(/用户名|Username/i).fill('admin');
    await page.getByLabel(/密码|Password/i).fill('wrong-password');
    await page.getByRole('button', { name: /登录|Login/i }).click();

    await expect(page.getByText('Invalid username or password')).toBeVisible();
  });

  test('surfaces login rate-limit errors on login', async ({ page }) => {
    await mockPublicInfo(page, { private_site: true });
    await mockSession(page, { logged_in: false, username: 'Guest' });
    await page.route('**/api/login', async (route) => {
      await route.fulfill({
        status: 429,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Too many login attempts, please try again later' }),
      });
    });

    await page.goto('/');

    await page.getByLabel(/用户名|Username/i).fill('admin');
    await page.getByLabel(/密码|Password/i).fill('admin');
    await page.getByRole('button', { name: /登录|Login/i }).click();

    await expect(page.getByText('Too many login attempts, please try again later')).toBeVisible();
  });

  test('navigates to admin site settings after login', async ({ page }) => {
    await mockPublicInfo(page);

    let loginCallCount = 0;
    await page.route('**/api/me', async (route) => {
      loginCallCount += 1;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          loginCallCount <= 1
            ? { logged_in: false, username: 'Guest' }
            : { logged_in: true, username: 'admin' },
        ),
      });
    });

    await page.route('**/api/login', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(envelope({})),
      });
    });

    await mockSiteSettings(page);

    await page.goto('/admin/settings/site');

    await page.getByLabel(/用户名|Username/i).fill('admin');
    await page.getByLabel(/密码|Password/i).fill('admin');
    await page.getByRole('button', { name: /登录|Login/i }).click();

    await expect(page.getByRole('heading', { name: /站点设置|Site Settings/i })).toBeVisible();
    await expect(page.getByLabel(/站点名称|Site Name/i)).toBeVisible();
  });

  test('generates temporary share credentials on the server', async ({ page }) => {
    const serverToken = 'A'.repeat(43);
    let generatedPayload: unknown = null;
    await mockPublicInfo(page);
    await mockSession(page, { logged_in: true, username: 'admin' });
    await mockSiteSettings(page, {
      onShareToken: async (route, settings) => {
        generatedPayload = route.request().postDataJSON();
        settings.tempory_share_token = serverToken;
        settings.tempory_share_token_expire_at = 1_800_000_000;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(envelope({
            tempory_share_token: serverToken,
            tempory_share_token_expire_at: settings.tempory_share_token_expire_at,
          })),
        });
      },
    });

    await page.goto('/admin/settings/site');
    await page.getByLabel(/有效时长|Duration/i).fill('4');
    await page.getByRole('button', { name: /生成链接|Generate Link/i }).click();

    await expect(page.getByLabel(/当前分享链接|Current share link/i)).toHaveValue(
      `${new URL(page.url()).origin}/?temp_key=${serverToken}`,
    );
    // review-2026-08-16 P3-16: the browser sends only lifetime, never a credential.
    expect(generatedPayload).toEqual({ expires_in_seconds: 14_400 });
  });

  test('shows custom HTML rejection errors when saving blocked injection', async ({ page }) => {
    let savedPayload: unknown = null;

    await mockPublicInfo(page);
    await mockSession(page, { logged_in: true, username: 'admin' });
    await mockSiteSettings(page, {
      onPost: async (route) => {
        savedPayload = route.request().postDataJSON();
        await route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'script tags are not allowed' }),
        });
      },
    });

    await page.goto('/admin/settings/custom');

    await expect(page.getByRole('heading', { name: /自定义设置|Custom Settings/i })).toBeVisible();
    await page.getByLabel(/自定义 Head|Custom Head/i).fill('<script>alert(1)</script>');
    await page.getByLabel(/自定义 Body|Custom Body/i).fill('<div onclick="evil()">blocked</div>');
    await page.getByRole('button', { name: /保存自定义注入|Save Custom Injection/i }).click();

    await expect(page.locator('.text-destructive').filter({ hasText: 'script tags are not allowed' }).first()).toBeVisible();
    expect(savedPayload).toEqual({
      custom_head: '<script>alert(1)</script>',
      custom_body: '<div onclick="evil()">blocked</div>',
    });
  });

  test('shows node list and updates detail panel when selecting another node', async ({ page }) => {
    await mockPublicInfo(page);
    await mockSession(page, { logged_in: true, username: 'admin' });
    await mockSiteSettings(page, { overrides: { allow_remote_exec: true } });
    await mockAdminClientList(page);

    await page.goto('/admin');

    await expect(page.getByRole('heading', { name: /节点管理|Node management/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /节点详情|Node detail/i })).toBeVisible();
    await expect(page.getByText('Alpha public detail note')).toBeVisible();

    await page.getByRole('row', { name: /Beta Node/ }).click();

    await expect(page.getByText('Beta public detail note')).toBeVisible();
    await expect(page.getByText('Ubuntu 24.04')).toBeVisible();
  });

  test('shows remote execution disabled state', async ({ page }) => {
    await mockPublicInfo(page);
    await mockSession(page, { logged_in: true, username: 'admin' });
    await mockSiteSettings(page, { overrides: { allow_remote_exec: false } });
    await mockRpc(page, { 'common:getNodes': rpcNodeDirectory });
    await mockExecHistory(page);

    await page.goto('/admin/exec');

    await expect(page.getByText(/远程执行已在通用设置中关闭|Remote execution is disabled in general settings/i)).toBeVisible();
    await page.getByRole('checkbox').first().check();
    await expect(page.getByRole('button', { name: /执行命令|Execute/i })).toBeDisabled();
  });

  test('shows terminal disabled state', async ({ page }) => {
    await mockPublicInfo(page);
    await mockSession(page, { logged_in: true, username: 'admin' });
    await mockSiteSettings(page, { overrides: { allow_terminal_access: false } });
    await mockAdminClientList(page, [adminClients[0]]);
    await mockAuditLogs(page);

    await page.goto(`/terminal?uuid=${adminClients[0].uuid}`);

    await expect(page.getByText(/网页终端已在通用设置中关闭|Web terminal access is disabled in general settings/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /连接终端|Connect Terminal/i })).toBeDisabled();
    await expect(page.getByRole('button', { name: /粘贴并发送|Paste & Send/i })).toBeDisabled();
  });

  test('guards the terminal route for signed-out visitors', async ({ page }) => {
    await mockPublicInfo(page);
    await mockSession(page, { logged_in: false, username: 'Guest' });

    await page.goto(`/terminal?uuid=${adminClients[0].uuid}`);

    await expect(page.getByRole('heading', { name: /Admin 登录|Admin Login/i })).toBeVisible();
    await expect(page.getByLabel(/用户名|Username/i)).toBeVisible();
    await expect(page.getByText(/网页终端|Web Terminal/i)).toHaveCount(0);
  });

  test('keeps the rotated token visible when every clipboard path fails', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async () => Promise.reject(new Error('clipboard denied')) },
      });
      Object.defineProperty(document, 'execCommand', {
        configurable: true,
        value: () => false,
      });
    });
    await mockPublicInfo(page);
    await mockSession(page, { logged_in: true, username: 'admin' });
    await mockSiteSettings(page, { overrides: { allow_remote_exec: true } });
    await mockAdminClientList(page);
    await page.route('**/api/admin/client/*/token/reset', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ token: 'rotated-token-123' }),
      });
    });

    await page.goto('/admin');
    const alphaRow = page.getByRole('row', { name: /Alpha Node/ });
    await alphaRow.getByRole('button', { name: /安装脚本|Install script/i }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: /重置 Token 并复制|Reset token & copy/i }).click();

    await expect(dialog.getByLabel(/一次性 Token|One-time token/i)).toHaveValue('rotated-token-123');
    // review-2026-08-17 P2-4: the command must read the token from stdin, never embed it.
    await expect(dialog.locator('textarea')).toHaveValue(/--token-stdin/);
    await expect(dialog.locator('textarea')).not.toHaveValue(/rotated-token-123/);
    await expect(dialog.getByText(/复制安装脚本失败|Failed to copy install script/i)).toBeVisible();
    await expect(dialog).toBeVisible();
  });

  test('shows mobile node cards on small viewport', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockPublicInfo(page);
    await mockSession(page, { logged_in: true, username: 'admin' });
    await mockSiteSettings(page, { overrides: { allow_remote_exec: true } });
    await mockAdminClientList(page);

    await page.goto('/admin');

    await expect(page.getByRole('heading', { name: /节点管理|Node management/i })).toBeVisible();
    await expect(page.locator('table')).toBeHidden();
    await expect(page.getByRole('button', { name: /终端|Terminal/i }).first()).toBeVisible();

    await page.getByText('Beta Node').first().click();
    await expect(page.getByText('Beta public detail note')).toBeVisible();
  });

  test('keeps the shared network quality chart usable on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await mockPublicInfo(page);
    await mockSession(page, { logged_in: true, username: 'admin' });
    await mockRpc(page, {
      'common:getNodes': { [adminClients[0].uuid]: rpcNodeDirectory[adminClients[0].uuid] },
      'common:getNodesLatestStatus': {
        [adminClients[0].uuid]: {
          client: adminClients[0].uuid,
          online: true,
          cpu: 12,
          ram: 2 * 1024 ** 3,
          disk: 30 * 1024 ** 3,
          net_in: 1024,
          net_out: 2048,
          net_total_in: 1024 ** 3,
          net_total_out: 2 * 1024 ** 3,
          uptime: 3600,
          process: 42,
          time: '2026-08-08T13:30:00Z',
        },
      },
    });
    await page.route('**/api/records/ping*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(envelope({
          tasks: [
            { id: 1, name: '中国电信', interval: 60, avg: 42, loss: 0 },
            { id: 2, name: '中国联通', interval: 60, avg: 68, loss: 1.2 },
            { id: 3, name: '中国移动', interval: 60, avg: 91, loss: 6 },
          ],
          records: [
            { task_id: 1, time: '2026-08-08T13:00:00Z', value: 40 },
            { task_id: 1, time: '2026-08-08T13:30:00Z', value: 42 },
            { task_id: 2, time: '2026-08-08T13:00:00Z', value: 65 },
            { task_id: 2, time: '2026-08-08T13:30:00Z', value: 68 },
            { task_id: 3, time: '2026-08-08T13:00:00Z', value: 88 },
            { task_id: 3, time: '2026-08-08T13:15:00Z', value: -1 },
            { task_id: 3, time: '2026-08-08T13:30:00Z', value: 91 },
          ],
        })),
      });
    });

    await page.goto('/');
    await page.getByRole('button', { name: /网络质量监控|Network quality/i }).first().click();

    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: /共图|Compare/i }).click();
    const chart = dialog.getByRole('img', { name: /Ping 延迟图表|Ping latency chart/i });
    await expect(chart).toBeVisible();
    await expect(dialog.getByText('6.00%').first()).toBeVisible();
    await expect(dialog.getByText('1.20%').first()).toBeVisible();

    const sizing = await chart.evaluate((element) => {
      const parent = element.parentElement;
      const viewBoxWidth = Number(element.getAttribute('viewBox')?.split(/\s+/)[2] ?? 0);
      return {
        chartWidth: element.getBoundingClientRect().width,
        parentWidth: parent?.getBoundingClientRect().width ?? 0,
        parentScrollWidth: parent?.scrollWidth ?? 0,
        parentClientWidth: parent?.clientWidth ?? 0,
        viewBoxWidth,
        documentOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      };
    });

    expect(sizing.chartWidth).toBeLessThanOrEqual(sizing.parentWidth + 1);
    expect(sizing.parentScrollWidth).toBeLessThanOrEqual(sizing.parentClientWidth);
    expect(sizing.viewBoxWidth).toBeLessThan(500);
    expect(sizing.documentOverflow).toBe(false);
    await expect(dialog.locator('[aria-live="polite"]')).toBeVisible();
  });
});
