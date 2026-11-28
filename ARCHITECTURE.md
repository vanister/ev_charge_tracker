# Architecture

Living document of shared contracts, patterns, and structure for the EV Charge Tracker codebase. Agents and contributors use this to understand what exists and how to integrate with it.

Last updated: 2026-11-28

---

## Provider Hierarchy

Providers wrap the app in a specific order. New providers must slot into this hierarchy correctly.

```
ErrorBoundary
  └─ DatabaseProvider          ← Dexie db instance
       └─ ThemeProvider        ← light/dark/system theme
            └─ AppInitializationProvider  ← seeds defaults, loads config
                 └─ RouterProvider
                      └─ App
                           └─ ToastProvider  ← toast notifications
                                └─ AssistantProvider  ← assistant state for every route (above Layout)
                                     └─ Outlet (routes)
```

`AssistantProvider` sits above every route so the conversation is not tied to one page. It lives in `App`, inside `ToastProvider`, because `Toast` renders a router `Link` and so must stay inside the router.

`LayoutConfigProvider` is rendered inside `Layout.tsx` (wraps the main content area with tab bar/header state). `Layout` also renders the `<Assistant />` UI, so the floating button can read `hideTabBar`, and wraps `<Outlet />` in `PageTransition` for the enter animation.

---

## Data Layer

### Database (Dexie v4, IndexedDB)

All data is local. The only server code is the stateless assistant Worker (see [Worker](#worker-assistant-api)), which never sees the database. The single database instance is provided via `DatabaseProvider` and consumed exclusively through hooks (never import `db` directly in components).

**Tables and indexes:**

| Table                | Primary Key | Indexes                                |
|----------------------|-------------|----------------------------------------|
| `vehicles`           | `id`        | `isActive`, `createdAt`                |
| `sessions`           | `id`        | `vehicleId`, `locationId`, `chargedAt`, `[vehicleId+chargedAt]` |
| `locations`          | `id`        | `isActive`, `createdAt`, `order`       |
| `settings`           | `key`       | —                                      |
| `systemConfig`       | `key`       | —                                      |
| `maintenanceRecords` | `id`        | `vehicleId`, `servicedAt`, `[vehicleId+servicedAt]` |

### Entity Schemas (Zod, defined in `src/data/schemas.ts`)

Types are inferred from Zod schemas in `src/data/data-types.ts`:

```ts
type Vehicle = {
  id: string;
  name?: string;
  make: string;
  model: string;
  year: number;        // integer
  trim?: string;
  batteryCapacity?: number;
  range?: number;
  notes?: string;
  icon: string;        // emoji or custom string, NOT constrained to IconName
  createdAt: number;   // epoch ms
  isActive: ActiveState;
};

type Location = {
  id: string;
  name: string;
  icon: IconName;
  color: string;       // hex value
  defaultRate: number;
  createdAt: number;
  isActive: ActiveState;
  order?: number;
};

type ChargingSession = {
  id: string;
  vehicleId: string;
  locationId: string;
  energyKwh: number;
  ratePerKwh: number;
  costCents: number;   // auto-calculated: Math.round(energyKwh * ratePerKwh * 100)
  chargedAt: number;   // epoch ms
  notes?: string;
};

type Settings = {
  key: 'app-settings';
  onboardingComplete: boolean;
  backupReminderInterval: BackupReminderInterval;
  lastBackupAt?: number;
  backupReminderDismissedAt?: number;
};

type MaintenanceRecord = {
  id: string;
  vehicleId: string;
  type: MaintenanceType;
  description: string;
  costCents?: number;
  mileage?: number;
  serviceProvider?: string;
  servicedAt: number;
  nextDueDate?: number;
  nextDueMileage?: number;
  notes?: string;
  createdAt: number;
};

type ActiveState = 0 | 1;  // soft delete pattern
```

### ID Generation

All entity IDs use `crypto.randomUUID()` via the `generateId()` utility in `src/utilities/dataUtils.ts`.

---

## Hook Contracts

All data hooks follow the same pattern: call `useDatabase()` internally, return an object of `useCallback`-wrapped async functions that return `Promise<Result<T>>`.

### useVehicles

```ts
function useVehicles(): {
  getVehicleList(activeOnly?: boolean): Promise<Result<Vehicle[]>>;
  getVehicle(id: string): Promise<Result<Vehicle | undefined>>;
  createVehicle(input: CreateVehicleInput): Promise<Result<Vehicle>>;
  updateVehicle(id: string, input: UpdateVehicleInput): Promise<Result<Vehicle>>;
  deleteVehicle(id: string): Promise<Result<void>>;
}
// CreateVehicleInput = Omit<Vehicle, 'id' | 'createdAt' | 'isActive'>
// UpdateVehicleInput = Partial<Omit<Vehicle, 'id' | 'createdAt'>>
// Input types defined in src/pages/settings/vehicles/vehicle-types.ts
```

### useSessions

```ts
function useSessions(): {
  getSessionList(filters?: SessionFilters): Promise<Result<ChargingSession[]>>;
  getSession(id: string): Promise<Result<ChargingSession | undefined>>;
  createSession(input: CreateSessionInput): Promise<Result<ChargingSession>>;
  updateSession(id: string, input: UpdateSessionInput): Promise<Result<ChargingSession>>;
  deleteSession(id: string): Promise<Result<void>>;
  hasAnySessions(): Promise<Result<boolean>>;
}
// SessionFilters = { vehicleId?: string; locationId?: string; dateRange?: { start: number; end: number } }
// CreateSessionInput = Omit<ChargingSession, 'id' | 'costCents'>  (cost auto-calculated)
// UpdateSessionInput = Partial<Omit<ChargingSession, 'id'>>
// Input types defined locally in the hook file
```

### useLocations

```ts
function useLocations(): {
  getLocationList(all?: boolean): Promise<Result<Location[]>>;
  getLocation(id: string): Promise<Result<Location | undefined>>;
  createLocation(loc: NewLocation): Promise<Result<Location>>;
  updateLocation(id: string, loc: UpdateLocation): Promise<Result<Location>>;
  deleteLocation(id: string): Promise<Result<void>>;
}
// NewLocation = Omit<Location, 'id' | 'createdAt' | 'isActive'>
// UpdateLocation = Partial<Omit<Location, 'id' | 'createdAt'>>
// Input types defined in src/pages/settings/locationHelpers.ts
```

### useMaintenanceRecords

```ts
function useMaintenanceRecords(): {
  getMaintenanceRecordList(vehicleId?: string): Promise<Result<MaintenanceRecord[]>>;
  getMaintenanceRecord(id: string): Promise<Result<MaintenanceRecord | undefined>>;
  createMaintenanceRecord(input: CreateMaintenanceRecordInput): Promise<Result<MaintenanceRecord>>;
  updateMaintenanceRecord(id: string, input: UpdateMaintenanceRecordInput): Promise<Result<MaintenanceRecord>>;
  deleteMaintenanceRecord(id: string): Promise<Result<void>>;
}
// CreateMaintenanceRecordInput = Omit<MaintenanceRecord, 'id' | 'createdAt'>
// UpdateMaintenanceRecordInput = Partial<Omit<MaintenanceRecord, 'id' | 'createdAt'>>
// Input types defined locally in the hook file
```

### useSettings

```ts
function useSettings(): {
  getSettings(): Promise<Result<Settings | undefined>>;
  updateSettings(updates: Partial<Omit<Settings, 'key'>>): Promise<Result<boolean>>;
  completeOnboarding(): Promise<void>;
}
```

### useUserPreferences

```ts
function useUserPreferences(storage?: Storage): {
  preferences: UserPreferences;
  updatePreferences(partial: Partial<UserPreferences>): void;
  resetPreferences(): void;
}
```

`UserPreferences` is stored in `localStorage` (not IndexedDB):

```ts
type UserPreferences = {
  lastVehicleId?: string;
  lastLocationId?: string;
  recentSessionsLimit: number;
  sessionsFilterTimeRange?: string;
  sessionsFilterVehicleId?: string;
  sessionsFilterLocationId?: string;
  sessionsFilterIsOpen?: boolean;
  dashboardFilterTimeRange?: string;
  dashboardFilterVehicleId?: string;
  dashboardFilterLocationId?: string;
  dashboardFilterIsOpen?: boolean;
  maintenanceFilterVehicleId?: string;
};
```

### UI Hooks

```ts
function useDatabase(): { db: EvChargTrackerDb };
function useAppInitialization(): { isInitialized: boolean; error: string | null };
function useTheme(): { theme: ThemeMode; resolvedTheme: 'light' | 'dark'; updateTheme(theme: ThemeMode): Promise<void> };
function useLayoutConfig(): { title: string; setTitle(title: string): void; hideTabBar: boolean; setHideTabBar(value: boolean): void };
function useToast(): { toasts: Toast[]; showToast(options: ShowToastOptions): string; dismissToast(id: string): void };
function usePageConfig(title: string, hideTabBar?: boolean): { updateTitle(title: string): void };
function useImmerState<T>(initialValue: T | (() => T)): readonly [T, (updater: T | ((draft: T) => void)) => void];
function useNavigationGuard(options: { enabled: boolean; message?: string | (() => string) }): void;
function useBackupReminder(dontShow?: boolean): { needsReminder: boolean; dismissReminder(): Promise<void> };
function useAppUpdateAvailable(dontToast?: boolean): { needsUpdate: boolean; applyUpdate(): void };
function useScrollToHash(): void;
function useNotificationPermission(): { permission: NotificationPermission; requestPermission(): Promise<void> };
function useOAuth(): { saveTokens, getTokens, getProviderConfig, exchangeAndSave };
```

### Assistant Hooks

The assistant is an optional, online-only feature. `AssistantProvider` is the single owner of its state (`useImmerState`): the registered scope, messages, the short history sent with each request, open state, panel size, sending and disabled. Nothing assistant-related is written to IndexedDB or `localStorage`; it all resets on reload.

```ts
function useAssistantContext(): AssistantContextValue;
// scope, messages, isOpen, panelSize ('half' | 'full'), isSending, isDisabled,
// open(), close(), togglePanelSize(), send(text), approve(messageId), discard(messageId), openInForm(messageId),
// registerScope(scope), clearScope()

// Registers a page's scope while the page is mounted. Callers pass a memoized scope.
function useAssistantScope(scope: AssistantScope): void;

function useOnlineStatus(): { isOnline: boolean };

// Sessions area. SessionsList (mode 'list') and SessionDetails ('add' | 'edit') pass in what they already loaded.
function useSessionAssistant(options: {
  mode: AssistantMode;                     // 'list' | 'add' | 'edit'
  vehicles: VehicleRecord[];
  locations: LocationRecord[];
  preferences: UserPreferences;
  updatePreferences(partial: Partial<UserPreferences>): void;
  editing?: ChargingSessionRecord;         // edit mode: the stored session
  dateTimePrefs?: DateTimeFormatPrefs;     // list mode: card date format
  patchForm?: (patch: Partial<SessionFormData>) => void;  // form modes: merges a proposal into the open form
  onSaved?: () => void;                    // list mode: reload after an approved save
  clock?: () => number;                    // defaults to Date.now
  timeZone?: string;                       // defaults to the device time zone
}): void;

// SessionDetails only. Applies a draft handed over by "Open in form" once the form has loaded.
function useAssistantDraft(options: { isReady: boolean; patchForm: (patch: Partial<SessionFormData>) => void }): void;
```

`AssistantScope` (`src/contexts/AssistantContext.ts`) is what a page registers: `area`, `mode`, `buildContext()`, `onProposal(args)`, `approve(card)` and `openInForm(card)`. A scope from a different area or mode starts the conversation over; leaving the page clears it and closes the panel.

**One round trip per message.** `send` posts the message, the capped history and `scope.buildContext()`, then waits for one JSON response. A reply is shown as text; a proposal goes to `scope.onProposal` and its outcome is shown (an approval card on the list, a patched form on the add and edit pages, or a question). Only completed exchanges join the history, so a failed send leaves nothing behind. A reply that arrives after the conversation started over is dropped.

---

## Worker (assistant API)

`worker/` is the app's only server code. `wrangler.jsonc` sets `main: worker/index.ts` and the `@cloudflare/vite-plugin` builds it with the app (`dist/client` holds the static assets, `dist/evchargetracker` the Worker). Runtime types come from `@cloudflare/workers-types`; `worker/worker-types.ts` declares `Env`.

**Entry (`worker/index.ts`).** `POST /api/assistant` goes to the endpoint, any other `/api/*` returns a JSON 404, everything else falls through to `env.ASSETS.fetch`. `assets.run_worker_first` is `["/api/*"]` so static requests never wake the Worker.

**Bindings and vars** (no account id or secret is in the repo):

| Name                          | Kind       | Purpose                                                                    |
|-------------------------------|------------|----------------------------------------------------------------------------|
| `ASSETS`                      | assets     | Static app, SPA fallback                                                   |
| `AI`                          | Workers AI | The model call, only inside `createWorkersAiClient`                        |
| `ASSISTANT_RATE_LIMIT`        | rate limit | Per-IP limit (10 per 60s, counted per Cloudflare location, so approximate) |
| `ASSISTANT_ENABLED`           | var        | Kill switch. `"true"` enables. `keep_vars: true` keeps a dashboard flip on deploy |
| `ASSISTANT_MODEL`             | var, optional | Workers AI model name (default `@cf/google/gemma-4-26b-a4b-it`)         |
| `ASSISTANT_MAX_OUTPUT_TOKENS` | var, optional | Default 512                                                             |
| `ASSISTANT_MAX_REQUEST_BYTES` | var, optional | Default 65536                                                           |

The optional vars are read by `readAssistantConfig(env)` (`assistantConfig.ts`) and listed in `.dev.vars.example`. `PROMPT_VERSION` is a constant there, because it describes the code, not the deployment.

**Request path** (`handleAssistantRequest(request, env, { model })`):

```
method check (405)
  → assistantGate          kill switch, then per-IP limit, before the body is read
  → size cap               Content-Length and the bytes actually read
  → assistantRequestSchema (zod, strict)
  → buildPrompt            system prompt + capped history + newest user turn with escaped <context>
  → ModelClient.complete   one call, no streaming, tools for the request's area only
  → toAssistantResponse    reply | proposal | error
  → JSON response
```

Every outcome except a wrong method is HTTP 200 with a JSON `AssistantResponse` and `Cache-Control: no-store`. `ErrorCode`: `invalid_request | disabled | rate_limited | quota_exhausted | model_error | unavailable`.

**Seams.**
- `ModelClient` (`modelClient.ts`): `complete(input): Promise<ModelResult>`, which yields text plus tool calls, or an error kind (`quota | capacity | model`). `createWorkersAiClient(ai, modelName)` is the only Workers AI code; `parseWorkersAiResponse` reads the documented `{ response, tool_calls }` shape and tolerates the OpenAI-style `choices` shape. Tests swap in a fake.
- Tool registry (`tools/toolRegistry.ts`): `getToolsForArea(area)` and `toModelTools(tools)`. v1 has one tool, `proposeSession`. Tools are tagged with where they run so a read tool can be added later without changing what the model sees.
- Versions: `PROMPT_VERSION` (`assistantConfig.ts`) and `TOOLS_VERSION` (`shared/assistant-tools.ts`). Bump them when the prompt or tool set changes.

**Logging.** One `console.log(JSON.stringify(...))` per request with `area`, `outcome` (`reply`, `proposal` or an error code), `promptVersion`, `toolsVersion` and `model`. Message text, history, context and tool arguments are never logged.

**Secrets (public repo).** No secrets, tokens or account ids in code, config or tests. Worker secrets go in the Cloudflare dashboard or `wrangler secret put`; local values go in `.dev.vars` (gitignored); only `.dev.vars.example` is committed. The client bundle holds no keys and secret scanning stays on.

**Service worker.** `vite.config.ts` adds `navigateFallbackDenylist: [/^\/api\//]`, so the PWA never answers `/api/` with the SPA shell. API responses are never precached.

**Local dev.** The `AI` binding only runs remotely, so `vite dev` starts without a Cloudflare login and the assistant call fails there. Run `REMOTE_BINDINGS=true npm run dev` after `wrangler login` to use the real model.

### Shared contracts (`shared/`)

Imported by both the Worker and the client; no imports from `src/` or `worker/`.

- `assistant-contracts.ts`: `AssistantRequest` (`area`, `message`, `history`, `context`), `AssistantResponse` (`reply | proposal | error`), `Turn` (`user | assistant` text), `SessionContext`, `Ref`, `Handle`, `AssistantArea`. Dates are local date-time strings (`YYYY-MM-DDTHH:mm`) plus `timeZone`, never epoch ms.
- `assistant-tools.ts`: the zod schemas (`assistantRequestSchema`, `assistantResponseSchema`, `proposeSessionArgsSchema`, `sessionSummarySchema`, `handleSchema`), the `ToolDefinition` type, `ErrorCode`, and the caps (`MAX_HISTORY_TURNS`, `MAX_MESSAGE_CHARS`, `MAX_ASSISTANT_TEXT_CHARS`, `MAX_REFS`, `MAX_NAME_CHARS`, `MAX_NOTES_CHARS`). The client validates every response with `assistantResponseSchema`.
- `result-types.ts` and `resultUtils.ts`: the `Result<T>` pattern, shared by the app and the Worker.

**Handles.** Vehicles, locations and the edited session are referenced by short per-conversation handles (`v1`, `l2`, `s1`) instead of ids. The client keeps the handle map and rejects any handle it did not issue.

**Where validation happens.** The Worker drops invalid optional tool arguments (`validateToolArgs`); the client checks the response shape, validates again while resolving, and on Save with the session schema.

---

## Result Pattern

All fallible operations return `Result<T>` instead of throwing. Types in `shared/result-types.ts`, constructors in `shared/resultUtils.ts` (shared with the Worker):

```ts
type Success<T> = { readonly success: true; readonly data: T };
type Failure = { readonly success: false; readonly error: string };
type Result<T> = Success<T> | Failure;

function success(): Success<void>;
function success<T>(data: T): Success<T>;
function failure(error: string): Failure;
```

Usage: check `result.success` before accessing `result.data`. Hook CRUD methods wrap Dexie calls in try/catch and return `failure(message)` on error.

---

## Routing Structure

React Router v7 with this route tree:

```
/error                                → ErrorPage
/onboarding                           → Onboarding (3-step wizard)
/auth/callback                        → OAuthCallback

[RequireOnboarding guard]
  [Layout shell — header + tab bar]
    /                                 → Dashboard
    /sessions                         → SessionsList
    /sessions/add                     → SessionDetails (create mode)
    /sessions/:id/edit                → SessionDetails (edit mode)
    /maintenance                      → MaintenanceList (optional ?vehicleId= filter)
    /maintenance/add                  → MaintenanceDetails (create, optional ?vehicleId= pre-select)
    /maintenance/:id/edit             → MaintenanceDetails (edit)
    /settings                         → Settings (includes Vehicles section, #vehicles)
    /settings/vehicles/add            → VehicleDetails (create mode)
    /settings/vehicles/:id/edit       → VehicleDetails (edit mode)
    /settings/locations/:id/edit      → LocationDetails
    /settings/gas-comparison/edit     → GasComparisonDetails
    *                                 → NotFoundPage
```

**Pattern:** Detail pages handle both create and edit. Presence of `:id` param determines the mode.

**Assistant:** the floating assistant is offered on the session pages only (`/sessions`, `/sessions/add`, `/sessions/:id/edit`), because only those call `useSessionAssistant`. Adding an area means its tools in `toolRegistry`, a context builder, an area hook, and one call on each page that opts in.

**Bottom tabs:** Dashboard (`/`), Sessions (`/sessions`), Service (`/maintenance`), Settings (`/settings`). Vehicles are managed in the Settings Vehicles section. The maintenance list filter is remembered in `maintenanceFilterVehicleId`; a `?vehicleId=` query param takes precedence (used by the wrench link on each vehicle).

---

## Shared Components (`src/components/`)

Reusable UI building blocks. Key contracts:

| Component            | Key Props                                                    |
|----------------------|--------------------------------------------------------------|
| `Button`             | `variant: 'primary' \| 'secondary'`, `fullWidth?`, `type?`  |
| `FormInput`          | `id`, `label`, `required?` + native input attrs              |
| `FormSelect`         | `id`, `label`, `options?: SelectOption[]` or `children`       |
| `FormTextarea`       | `id`, `label`, `required?` + native textarea attrs           |
| `Icon`               | `name: IconName`, `size?: 'sm' \| 'md' \| 'lg'`, `color?`  |
| `IconGrid`           | `selectedIcon?`, `onIconSelect`                               |
| `Section`            | `title`, `children`, `action?`, `noCard?`, `id?`            |
| `SectionHeader`      | `title?`, `action?`                                           |
| `EmptyState`         | `icon?`, `title`, `message`, `actionLabel?`, `onAction?`     |
| `Toast`              | `Toast & { onDismiss }`                                       |
| `ToastContainer`     | (none — portal-rendered)                                      |
| `ButtonRow`          | `options`, `value`, `onChange`                                 |
| `ItemListButton`     | `label`, `onClick`, `variant?`                                |
| `FormFooter`         | `children` (fixed bottom container for form actions)          |
| `FileSelect`         | `accept?`, `onChange` (forwardRef)                            |
| `SessionsFilter`     | vehicles, locations, selected IDs, time range, callbacks      |
| `ExportBackupButton` | `onSuccess?`, `onError?`, `label?`, `disabled?`              |
| `RestoreBackupButton`| `onSuccess`, `onError?`, `label?`, `skipConfirm?`            |
| `FullscreenLoader`   | `header?`, `description?`                                     |
| `GenericError`       | (none — ErrorBoundary fallback)                               |
| `RequireOnboarding`  | (none — route guard, renders Outlet)                          |

### Assistant components (`src/components/assistant/`)

All read from `AssistantContext` via `useAssistantContext`; none hold business logic.

| Component             | Role                                                                                   |
|-----------------------|----------------------------------------------------------------------------------------|
| `Assistant`           | Nothing unless a scope is registered and not disabled; the panel when open, else the button |
| `AssistantButton`     | Fixed button above the tab bar, or above `FormFooter` when `hideTabBar` is true        |
| `AssistantPanel`      | Bottom sheet at half or full height (`dvh`), with expand or shrink and close buttons    |
| `AssistantTranscript` | Messages, a "Thinking..." line while sending, scrolls to the newest                   |
| `AssistantMessage`    | One message bubble, plus its `ApprovalCard` when it has one                            |
| `AssistantInput`      | Textarea, Enter sends and Shift+Enter adds a line, disabled while sending or offline    |
| `ApprovalCard`        | Title, `ApprovalCardRow` per field, then `ApprovalCardActions` or `ApprovalCardStatus`   |

The panel opens at half height and drops back to half after a form patch so the form stays visible. `index.html` sets `interactive-widget=resizes-content`, so the `dvh` heights keep the panel above the software keyboard without JS.

`FormInput`, `FormSelect` and `FormTextarea` take an optional `isHighlighted` prop. `SessionForm` uses it for the fields the assistant patched, until the user edits them.

---

## Helpers & Utilities

### Helpers (domain logic, `src/helpers/`)

```ts
// sessionHelpers.ts
createVehicleMap(vehicles: Vehicle[]): Map<string, Vehicle>
createLocationMap(locations: Location[]): Map<string, Location>
getVehicleDisplayName(vehicle: Vehicle): string
groupSessionsByDate(sessions, vehicleMap, locationMap): SessionsByDate

// statsHelpers.ts
computeStats(sessions, locationMap, allSessions, vehicleMap, settings): SessionStats
buildRecentSessions(sessions, vehicleMap, locationMap, limit?): SessionWithMetadata[]

// chartHelpers.ts
buildChartData(sessions, locations, numDays?): ChartData
buildMonthlyChartData(sessions, locations, numMonths): ChartData
getChartNumDays(timeRange: TimeFilterValue): number
getChartNumMonths(timeRange: TimeFilterValue, sessions): number

// gasComparisonHelpers.ts
computeGasComparison(sessions, settings, vehicles): GasComparisonResult

// preferenceHelpers.ts
readPreferences(storage?): UserPreferences
writePreferences(prefs, storage?): void
clearPreferences(storage?): void

// assistantHelpers.ts
createMessage(role, text, extras?): AssistantMessage
buildAssistantRequest(scope, message, history): AssistantRequest
toAssistantReply(result, scope): AssistantReply      // what a round trip shows and remembers
appendExchange(history, userText, assistantText): Turn[]
getApprovalRows(card): ApprovalRow[]
```

### Session assistant helpers (`src/pages/sessions/`)

Pure, named function declarations; the clock and time zone are always parameters. Their types live in `session-types.ts`.

```ts
// sessionAssistantContext.ts
issueHandle(handles, kind, id): { handle, handles }        // reuses an existing handle, never mutates
buildSessionContext(input, now, timeZone): { context, handles }

// resolveSessionProposal.ts
resolveSessionProposal(args, ctx): Resolution             // resolved | needs_clarification | rejected
toProposalOutcome(resolution, ctx): ProposalOutcome       // list: approval card, form pages: applied

// sessionAssistantForm.ts
toSessionFormPatch(session, fields?): Partial<SessionFormData>
toCreateSessionInput(session)
parseAssistantDraft(navigationState): ResolvedSession | undefined
```

Resolving: handles must exist and be the right kind; free text matches a name case-insensitively, exact before partial, and zero or several matches ask which one. A create fills clear defaults (last used vehicle and location, the location's default rate, now) and lists them in `defaulted`; a missing energy asks "How many kWh did you add?". An update only applies on the edit page, to the open session, and only changes the given fields.

### Utilities (pure functions, `src/utilities/`)

```ts
// dataUtils.ts — generateId(generator?: Crypto): string
// dateUtils.ts — date-fns wrappers: formatDate, formatDateTime, isSameDay, startOfDay, subDays, getDateRangeForTimeFilter, etc.
// formatUtils.ts — formatCost, formatEnergy, formatRate, formatBytes, formatBackupReminderInterval
// backupUtils.ts — exportBackup, readBackupFile, restoreBackup, isBackupOverdue
// themeUtils.ts — getSystemTheme, getStoredTheme, applyTheme
// notificationUtils.ts — browser notification API helpers
// authUtils.ts — OAuth helpers: buildAuthorizationUrl, parseAuthCallback, exchangeCodeForTokens, state/verifier storage
// syncUtils.ts — buildSyncFile, parseSyncFile, exportSyncFile, importSyncFile
// pkceUtils.ts — generatePkcePair
// assistantClient.ts — postAssistantMessage(request, fetchFn?): Promise<Result<AssistantResponse>>
```

---

## File Organization Conventions

```
shared/               ← contracts, tool schemas and Result, imported by both the Worker and the client
worker/               ← Cloudflare Worker: index.ts entry, worker-types.ts, assistant/ (endpoint, config, prompt, model client), gate/, tools/
tests/                ← Vitest tests, mirroring src/, worker/ and shared/ (worker tests are type-checked by tsconfig.worker.json)
src/
├── components/       ← shared, reusable UI components
│   └── assistant/    ← floating assistant button, panel, transcript, messages, input, approval card
├── contexts/         ← React.createContext definitions only
├── providers/        ← context provider components
├── hooks/            ← custom hooks (data access + UI behavior)
├── data/             ← Dexie db, schemas, constants, data-types
├── types/            ← shared types used across features
├── helpers/          ← domain logic (session grouping, stats, charts)
├── utilities/        ← pure utility functions (dates, formatting, results)
├── pages/
│   ├── layout/       ← app shell (header, bottom tab bar, page transition)
│   ├── dashboard/    ← stats, charts, recent sessions, gas comparison, maintenance summary
│   ├── sessions/     ← session list, details/form, date grouping
│   ├── maintenance/  ← maintenance records list (vehicle filter), details/form
│   ├── settings/     ← settings, locations, backup, theme, gas comparison, notifications
│   │   └── vehicles/ ← vehicles settings section, details/form
│   ├── onboarding/   ← 3-step wizard
│   └── auth/         ← OAuth callback (infrastructure only)
├── App.tsx           ← root component (init check + ToastProvider)
├── main.tsx          ← entry point (provider hierarchy)
├── router.tsx        ← route definitions
├── constants.ts      ← app-wide constants
└── index.css         ← global styles + Tailwind
```

**Rules:**
- Types stay close to their feature; move to `src/types/` only when shared across features
- No barrel/index files
- One component per file
- Feature-specific types live in `<feature>-types.ts` files alongside the feature

---

## Key Patterns for New Features

1. **Data hook:** Create in `src/hooks/use<Entity>.ts`, follow the CRUD pattern from existing hooks. Define input types locally unless shared.
2. **Page pair:** List page + Details page (handles create/edit via route param presence).
3. **Route:** Add to `router.tsx` inside the Layout children array.
4. **Types:** Feature-specific types in a `<feature>-types.ts` file next to the feature components.
5. **Soft delete:** Use `isActive: ActiveState` (0/1) — filter with `.where('isActive').equals(1)`.
6. **Forms:** Use `useImmerState` for form state. `FormInput`/`FormSelect`/`FormTextarea` for fields. `FormFooter` for action buttons. `useNavigationGuard` for unsaved changes.
7. **Page setup:** Call `usePageConfig(title)` at the top of each page component.
8. **Cost fields:** Store as `costCents` (integer). Display with `formatCost()`.
9. **Date fields:** Store as epoch ms (`number`). Display with `formatDate()` / `formatDateTime()`.
10. **Toasts:** Use `useToast().showToast({ message, variant })` for user feedback after mutations.
