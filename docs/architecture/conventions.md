# Conventions

[← Architecture index](../../ARCHITECTURE.md)

[AGENTS.md](../../AGENTS.md) holds the coding rules; this covers where things go and how a new feature fits in.

## File Organization Conventions

```
shared/               ← assistant types, tool schemas and Result, imported by both the Worker and the client
worker/               ← Cloudflare Worker: index.ts entry, worker-types.ts (Env only), assistant/ (endpoint, config, area registry and types, prompts, model client), gate/, tools/ (one file per area)
tests/                ← Vitest tests, mirroring app/, worker/ and shared/ (worker tests are type-checked by tsconfig.worker.json)
app/
├── components/       ← shared, reusable UI components
│   └── assistant/    ← floating assistant button, panel, transcript, messages, input, approval card
├── contexts/         ← React.createContext definitions only
├── providers/        ← context provider components
├── hooks/            ← custom hooks (data access + UI behavior)
├── data/             ← Dexie db, schemas, constants, data-types
├── types/            ← shared types used across features
├── helpers/          ← domain logic (session grouping, stats, charts)
├── utilities/        ← pure utility functions (dates, formatting, backup, theme, notifications)
├── pages/
│   ├── layout/       ← app shell (header, bottom tab bar, page transition)
│   ├── dashboard/    ← stats, charts, recent sessions, gas comparison, maintenance summary
│   ├── sessions/     ← session list (state in useSessionsList), details/form, date grouping
│   ├── maintenance/  ← maintenance records list (vehicle filter), details/form
│   ├── settings/     ← settings, locations, backup, theme, gas comparison, notifications, assistant opt-out
│   │   └── vehicles/ ← vehicles settings section, details/form
│   └── onboarding/   ← 4-step wizard
├── App.tsx           ← root component (init check, then Toast, VehiclesAndLocations and Assistant providers)
├── main.tsx          ← entry point (provider hierarchy)
├── router.tsx        ← route definitions
├── constants.ts      ← app-wide constants
└── index.css         ← global styles + Tailwind
```

**Rules:**
- Types stay close to their feature; move to `app/types/` only when shared across features
- No barrel/index files
- One component per file
- Feature-specific types live in `<feature>-types.ts` files alongside the feature

## Key Patterns for New Features

1. **Data hook:** Create in `app/hooks/use<Entity>.ts`, follow the CRUD pattern from existing hooks. Define input types locally unless shared.
2. **Page pair:** List page + Details page (handles create/edit via route param presence).
3. **Route:** Add to `router.tsx` inside the Layout children array.
4. **Types:** Feature-specific types in a `<feature>-types.ts` file next to the feature components.
5. **Soft delete:** Use `isActive: ActiveState` (0/1) — filter with `.where('isActive').equals(1)`.
6. **Forms:** Use `useImmerState` for form state. `FormInput`/`FormSelect`/`FormTextarea` for fields. `FormFooter` for action buttons. `useNavigationGuard` for unsaved changes.
7. **Page setup:** Call `usePageConfig(title)` at the top of each page component.
8. **Cost fields:** Store as `costCents` (integer). Display with `formatCost()`.
9. **Date fields:** Store as epoch ms (`number`). Display with `formatDate()` / `formatDateTime()`.
10. **Toasts:** Use `useToast().showToast({ message, variant })` for user feedback after mutations.
11. **Safe areas:** The viewport uses `viewport-fit=cover`, so the page draws under the status bar and home indicator. Anything pinned to the top or bottom edge pads by `var(--safe-top)` or `var(--safe-bottom)` from `app/index.css`, for example `pb-[calc(var(--safe-bottom)+1rem)]`. A page under `FormFooter` adds `var(--safe-bottom)` to its bottom spacer.
