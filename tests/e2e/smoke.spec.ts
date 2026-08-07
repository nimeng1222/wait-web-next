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
  } = {},
) {
  const settings = createSiteSettings(options.overrides);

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

test.describe('wait-web-next smoke', () => {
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
    await expect(dialog.locator('textarea')).toHaveValue(/rotated-token-123/);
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
});
