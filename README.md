# wait-web-next

Modern admin dashboard for infrastructure monitoring. React + TypeScript frontend designed to be embedded into [wait-monitor](https://github.com/nimeng1222/wait-monitor) as the default web UI.

## Architecture

This is the web frontend of the **Wait Monitor** system, which consists of three components:

| Component | Repo | Description |
|-----------|------|-------------|
| **wait-web-next** | This repo | Admin dashboard UI |
| **wait-monitor** | [nimeng1222/wait-monitor](https://github.com/nimeng1222/wait-monitor) | Main server with embedded frontend |
| **wait-agent** | [nimeng1222/wait-agent](https://github.com/nimeng1222/wait-agent) | Node monitoring agent |

## Features

- **Real-time monitoring** -- live node status, traffic, ping latency, network quality charts
- **Terminal access** -- WebSocket-based remote terminal with reconnection and clipboard support
- **Subscription management** -- billing overview, renewal alerts, cost breakdown by currency
- **Notification system** -- offline/load alerts, configurable message channels
- **API model monitoring** -- OpenAI-compatible relay/model health, history, and signed-in status dialog
- **Theme system** -- light/dark mode, custom theme upload and import
- **i18n** -- built-in Chinese and English, toggle at runtime
- **Responsive** -- adapts from mobile to desktop

## Tech Stack

- [React 19](https://react.dev/)
- [TypeScript](https://www.typescriptlang.org/)
- [Vite 6](https://vite.dev/)
- [Tailwind CSS 4](https://tailwindcss.com/)
- [Radix UI](https://www.radix-ui.com/)
- [React Router 7](https://reactrouter.com/)
- [xterm.js](https://xtermjs.org/)

## Getting Started

### Prerequisites

- Node.js >= 20
- npm >= 10

### Development

```bash
npm install
npm run dev
```

The dev server runs on `http://localhost:5173` by default. Configure the backend API proxy in `vite.config.ts`.

### Production Build

```bash
npm run build
```

Output is written to `dist/`. In production, this directory is embedded into the wait-monitor binary under `public/defaultTheme/dist`.

## Project Structure

```
src/
  app/
    layouts/          PublicLayout, AdminLayout
    providers/        AppProviders, AppStateProvider, ThemeProvider
    styles/           Global CSS, theme definitions
    router/           AppRouter, route definitions
  domains/
    about/            About page
    account/          Account settings (profile, 2FA, SSO)
    admin-clients/    Node list management (billing, monitoring)
    admin-nodes/      Node detail view
    compatibility/    Legacy URL compatibility redirect
    common/           404, placeholder pages
    exec/             Batch command execution
    home/             Dashboard overview, node cards, status panel
    logs/             Audit log viewer
    monitoring/       Service checks, OpenAI-compatible model monitoring, maintenance windows
    notifications/    Notification rules (general, offline, load)
    ping-tasks/       Ping/ICMP/TCP/HTTP task management
    sessions/         Session management
    settings/         Site, general, theme, sign-on, notification, custom settings
    subscriptions/    Subscription billing and renewal alerts
    terminal/         Remote terminal page
    theme-managed/    Theme-hosted configuration
  shared/
    i18n/             Language provider (zh/en)
    ui/               Reusable components (Card, Button, Badge, LoadingView, etc.)
    utils/            Formatting, HTTP client, CN class merge
    hooks/            Shared React hooks
```

## Configuration

### API Proxy

During development, set `VITE_API_BASE_URL` in `.env` or configure the proxy in `vite.config.ts` to point to your wait-monitor instance.

### Language

Default language is Chinese (`zh`). Switch to English via the language toggle in the header. Language preference is stored in `localStorage` under key `wait-lang`.

## Development Workflow

This project is the frontend layer. Full product releases follow this flow:

1. `wait-web-next` is built to `dist/`
2. `dist/` is copied into `wait-main/public/defaultTheme/dist`
3. `wait-main` is compiled with embedded frontend
4. `wait-agent` is compiled for all platforms
5. All binaries are published as GitHub Releases

See the [release script](https://github.com/nimeng1222/wait-release) for details.

## License

[See LICENSE](./LICENSE)
