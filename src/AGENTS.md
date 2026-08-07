# wait-web-next/src — Frontend

## OVERVIEW
React SPA: React 19 + React Router v8 + TypeScript + Vite + Tailwind CSS v4 (not Next.js).

## STRUCTURE
```
src/
├── domains/        # Feature modules (each = route segment)
│   ├── home/      # Dashboard (HomePage, components/, hooks/, types.ts, api.ts)
│   ├── settings/  # Site/theme/sign-on settings
│   ├── admin-clients/  # Client management
│   ├── terminal/  # WebSocket terminal (xterm)
│   ├── exec/      # Remote exec
│   ├── logs/      # Audit logs
│   ├── sessions/  # Session management
│   ├── notifications/  # Alert rules
│   ├── ping-tasks/    # Network monitoring
│   ├── subscriptions/  # Payment/plans
│   ├── node-detail/   # Single node view
│   └── ... (16 domains total)
├── app/            # App shell (bootstrap, providers, layouts, router)
├── shared/         # Reusable (ui/ Radix components, utils/, i18n/)
└── main.tsx        # Entry → ReactDOM.createRoot → AppBootstrap
```

## WHERE TO LOOK
| Task | Location |
|------|----------|
| Page component | `domains/{name}/pages/{Name}Page.tsx` |
| API calls | `domains/{name}/api.ts` (fetch wrappers) |
| Types | `domains/{name}/types.ts` |
| Hooks | `domains/{name}/hooks/use{Name}.ts` |
| Shared UI | `shared/ui/` (Button, Card, Badge, Dialog — Radix-based) |
| Routing | `app/router/routes.tsx`, `app/router/AppRouter.tsx` |
| i18n | `shared/i18n/` |

## CONVENTIONS
- Domain-driven: each feature = folder with `pages/`, `api.ts`, `types.ts`, `hooks/` (see root)
- Styling: Tailwind v4 utilities + `cn()` helper (`shared/utils/cn.ts`)
- UI primitives: Radix UI via `@radix-ui/react-slot` + `class-variance-authority`
- Icons: `lucide-react`
- Lazy loading: `app/router/lazyPage.ts`

## COMMANDS
```bash
npm run dev        # Vite dev server (host 0.0.0.0)
npm run build      # tsc -b && vite build
npx playwright test  # E2E tests
```
