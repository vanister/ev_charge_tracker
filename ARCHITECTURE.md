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
                                └─ Outlet (routes)
```

`LayoutConfigProvider` is rendered inside `Layout.tsx` (wraps the main content area with tab bar/header state). `AssistantProvider` sits inside it, around the routed page and the `<Assistant />` floating UI, so it only exists under `RequireOnboarding` and can read `useLayoutConfig`:

```
Layout
  └─ LayoutConfigProvider
       └─ AssistantProvider     ← open/collapsed/disabled state, current scope, transcript (useAssistant)
            ├─ animated page div → Outlet (routes)
            └─ Assistant          ← button or panel, only while a page has registered a scope
```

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

The assistant is an optional, online-only feature. Nothing assistant-related is written to IndexedDB or `localStorage`: the transcript and handle map live in memory and reset on reload.

```ts
// Used only by AssistantProvider. Owns the in-memory transcript and the request lifecycle.
function useAssistant(scope: AssistantScope | undefined, onDisabled: () => void): {
  transcript: TranscriptEntry[];
  isSending: boolean;
  send(text: string): Promise<void>;     // ignored while sending, when empty, or over MAX_MESSAGE_CHARS
  approve(entryId: string): Promise<void>;
  discard(entryId: string): void;
  openInForm(entryId: string): void;
  reset(): void;                         // also runs on its own when the scope's area or mode changes
}

// Registers a scope for as long as the calling page is mounted. Callers pass a memoized scope.
function useAssistantScope(scope: AssistantScope | undefined): void;

function useAssistantContext(): AssistantContextValue;  // useAssistant's result + isOpen, isCollapsed, isDisabled, scope, open, close, setCollapsed, registerScope, clearScope
function useOnlineStatus(): { isOnline: boolean };

// Sessions area. Called by SessionsList (mode 'list') and SessionDetails ('add' | 'edit').
function useSessionAssistant(options: {
  mode: 'list' | 'add' | 'edit';
  sessionId?: string;
  patchForm?: (patch: Partial<SessionFormData>) => void;  // form modes: merges the proposal into the open form
  onSaved?: () => void;                                    // list mode: lets the page reload after an approved save
  clock?: () => number;                                    // defaults to Date.now
  timeZone?: string;                                       // defaults to the device time zone
}): void;

// SessionDetails only. Applies a draft handed over by "Open in form" once the form has loaded.
function useAssistantDraft(options: { isReady: boolean; patchForm: (patch: Partial<SessionFormData>) => void }): void;
```

`AssistantScope` (`src/types/assistant-types.ts`) is what a page registers: `area`, `mode`, `sessionId?`, `buildContext()`, `runTool(call)`, `onProposal(proposal)`, `approve(card)` and `openInForm(card)`. The scope is registered only once vehicles, locations (and the edited session) have loaded and at least one active vehicle and location exist. Its callbacks read changing data through a ref, so the scope identity stays stable and registering never loops.

---

## Worker (assistant API)

`worker/` is the app's only server code. `wrangler.jsonc` sets `main: worker/index.ts` and the `@cloudflare/vite-plugin` builds it with the app (`dist/client` holds the static assets, `dist/evchargetracker` the Worker).

**Entry (`worker/index.ts`).** `POST /api/assistant` goes to the endpoint, any other `/api/*` returns a JSON 404, everything else falls through to `env.ASSETS.fetch`. `assets.run_worker_first` is `["/api/*"]` so static requests never wake the Worker.

**Bindings and vars** (all in `wrangler.jsonc`; no account id or secret is in the repo):

| Name                    | Kind        | Purpose                                                                                   |
|-------------------------|-------------|-------------------------------------------------------------------------------------------|
| `ASSETS`                | assets      | Static app, SPA fallback                                                                  |
| `AI`                    | Workers AI  | The model call, only inside `createWorkersAiClient`                                       |
| `ASSISTANT_RATE_LIMIT`  | rate limit  | Per-IP limit (10 per 60s, counted per Cloudflare location, so approximate)                |
| `ASSISTANT_ENABLED`     | var         | Kill switch. `"true"` enables. `keep_vars: true` stops a deploy overwriting a dashboard flip |

**Request path** (`assistantEndpoint.handleAssistantRequest(request, env, { model })`):

```
method check (405)
  → assistantGate        kill switch, then per-IP limit, before the body is read
  → size cap             Content-Length and the bytes actually read, MAX_REQUEST_BYTES
  → assistantRequestSchema (zod, strict)
  → buildPrompt          system prompt + capped history + newest user turn with escaped <context>
  → ModelClient.stream   tools from the registry for the request's area only
  → normalizeStream      → AssistantEvent
  → NDJSON response      one JSON event per line
```

Every outcome except a wrong method is HTTP 200 with `Content-Type: application/x-ndjson` and `Cache-Control: no-store`. Gate and validation failures are a single `error` event line.

**Event stream (`AssistantEvent`).** `text_delta`, `proposal` (whole, validated), `tool_call` (a read tool the client must run), `error` and `done`. Exactly one terminal event ends a stream: `done`, `error` or a read `tool_call` (which ends the request, and the client answers with a follow-up carrying `toolResult`). `ErrorCode`: `invalid_request | disabled | rate_limited | quota_exhausted | model_error | unavailable`.

**Seams.**
- `ModelClient` (`worker/assistant/modelClient.ts`): `stream(input): AsyncIterable<ModelChunk>`, chunks are `text`, `tool_call` (name + raw argument text) or `error` (`quota | capacity | model`). `createWorkersAiClient(ai, modelName)` is the only Workers AI code. Tests and later evals swap in a scripted fake.
- Tool registry (`worker/tools/toolRegistry.ts`): `getToolsForArea(area)` and `toModelTools(tools)`. v1 sessions area has `proposeSession` (propose, client) and `findSessions` (read, client). Each tool is tagged with where it runs, so a read tool can move to the Worker later without changing what the model sees.
- Versions: `PROMPT_VERSION` (`assistantLimits.ts`) and `TOOLS_VERSION` (`shared/assistant-tools.ts`). Bump them when the prompt or tool set changes.
- Limits and the model name live only in `worker/assistant/assistantLimits.ts` (`MODEL_NAME`, `MAX_REQUEST_BYTES`, `MAX_OUTPUT_TOKENS`, `MAX_TOOL_CALLS_PER_MESSAGE`).

**Logging.** One `console.log(JSON.stringify(...))` per request when its stream ends, holding `area`, `outcome` (`ok`, `tool_call`, `cancelled` or an error code), `proposals`, `toolCalls`, `promptVersion`, `toolsVersion` and `model`. Message text, history, context and tool arguments are never logged.

**Secrets (public repo).** No secrets, tokens or account ids in code, config or tests. Worker secrets go in the Cloudflare dashboard or `wrangler secret put`; local values go in `.dev.vars` (gitignored); only `.dev.vars.example` with placeholders is committed. The client bundle holds no keys and secret scanning stays on.

**Service worker.** `vite.config.ts` adds `navigateFallbackDenylist: [/^\/api\//]` and a `NetworkOnly` runtime rule for `/api/`, so the PWA never serves or caches assistant requests.

**Local dev.** The `AI` binding only runs remotely, so `vite dev` starts without a Cloudflare login and the assistant call fails there. Run `REMOTE_BINDINGS=true npm run dev` after `wrangler login` to use the real model. `npm run cf-typegen` regenerates `worker/worker-configuration.d.ts` after any `wrangler.jsonc` change.

### Shared contracts (`shared/`)

Imported by both the Worker and the client; no imports from `src/` or `worker/`.

- `assistant-contracts.ts`: types only. `AssistantEvent`, `Turn`, `AssistantRequest` (`area`, `message?`, `history`, `context`, `toolResult?`), `ToolResult`, `SessionContext`, `Ref`, `Handle`, `ErrorCode`, `AssistantArea`. Dates are local date-time strings (`YYYY-MM-DDTHH:mm`) plus `timeZone`, never epoch ms.
- `assistant-tools.ts`: the zod schemas (`handleSchema`, `proposeSessionArgsSchema`, `findSessionsArgsSchema`, `sessionSummarySchema`, `assistantRequestSchema`, all strict), the `ToolDefinition` type, and `TOOLS_VERSION`, `MAX_FIND_SESSIONS_RESULTS`, `MAX_HISTORY_TURNS`, `MAX_MESSAGE_CHARS`. Tool argument schemas are defined once and sent to the model with `z.toJSONSchema`.

**Handles.** Records are referenced by short per-conversation handles (`v1`, `l2`, `s3`) instead of ids. The client keeps the handle map (`sessionAssistantHelpers.issueHandle`) and rejects any handle it did not issue. The Worker returns a handle when the model matched one, else the user's words.

**Where validation happens.** The Worker drops invalid optional tool arguments (`validateToolArgs`); the client validates again in `resolveSessionProposal` and, on Save, with the session schema.

---

## Result Pattern

All fallible operations return `Result<T>` instead of throwing. Constructors in `src/utilities/resultUtils.ts`:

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

| Component            | Role                                                                                         |
|----------------------|----------------------------------------------------------------------------------------------|
| `Assistant`          | Renders nothing unless a scope is registered and the assistant is not disabled; else button or panel |
| `AssistantButton`    | Fixed button above the tab bar, or above `FormFooter` when `hideTabBar` is true              |
| `AssistantPanel`     | Bottom sheet with header (X), transcript and input. Collapses to a handle with the last line |
| `AssistantTranscript`| Entries, auto-scrolls to the newest, renders `ApprovalCard` for entries with a card          |
| `AssistantInput`     | `maxLength={MAX_MESSAGE_CHARS}`, disabled while sending or offline with a note               |
| `ApprovalCard`       | Display fields, a "default" tag on filled-in ones, Save / Open in form / Discard, then a final state |
| `useAssistantPanelGestures` | Swipe down past 80px (collapsed closes, expanded collapses), device back closes via `popstate`, lifts above the software keyboard, blurs on a card and also collapses on a form patch |

The history entry for the back gesture is pushed and popped by `AssistantProvider.open/close` through `assistantHistoryUtils` (handlers, not effects, because StrictMode runs effects twice).

`SessionForm` takes an optional `highlightedFields` set: fields the assistant patched get an accent ring until the user edits them.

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
createEntry(role, text, extras?): TranscriptEntry
capHistory(history): Turn[]
getAssistantErrorNotice(code): string | undefined   // undefined for 'disabled': the assistant just hides
outcomeToEntry(outcome): TranscriptEntry
getApprovalRows(card): ApprovalRow[]
```

### Session assistant helpers (`src/pages/sessions/sessionAssistantHelpers.ts`)

Pure, named function declarations. The clock and time zone are always parameters.

```ts
issueHandle(handles, kind, id): { handle, handles }        // reuses an existing handle, never mutates
buildSessionContext(input, now, timeZone): { context, handles }
resolveSessionProposal(args, ctx: ResolveContext): Resolution   // resolved | needs_clarification | rejected
toProposalOutcome(resolution, ctx): ProposalOutcome            // list mode: awaiting_approval card, form modes: applied
runFindSessions(args, deps): Promise<Result<{ summaries, sessions, handles }>>
toSessionFormPatch(session, fields?): Partial<SessionFormData>
toCreateSessionInput(session)
parseAssistantDraft(navigationState): ResolvedSession | undefined
```

Resolving: handles must exist and be the right kind; free text matches a name case-insensitively, exact before partial, and zero or several matches ask a question. A create fills clear defaults (last used vehicle and location, the location's default rate, now) and lists them in `defaulted`; a missing energy asks "How many kWh did you add?". An update starts from the stored session and applies only the given fields.

### Utilities (pure functions, `src/utilities/`)

```ts
// resultUtils.ts — Result<T> constructors (see Result Pattern section)
// dataUtils.ts — generateId(generator?: Crypto): string
// dateUtils.ts — date-fns wrappers: formatDate, formatDateTime, isSameDay, startOfDay, subDays, getDateRangeForTimeFilter, etc.
// formatUtils.ts — formatCost, formatEnergy, formatRate, formatBytes, formatBackupReminderInterval
// backupUtils.ts — exportBackup, readBackupFile, restoreBackup, isBackupOverdue
// themeUtils.ts — getSystemTheme, getStoredTheme, applyTheme
// notificationUtils.ts — browser notification API helpers
// authUtils.ts — OAuth helpers: buildAuthorizationUrl, parseAuthCallback, exchangeCodeForTokens, state/verifier storage
// syncUtils.ts — buildSyncFile, parseSyncFile, exportSyncFile, importSyncFile
// pkceUtils.ts — generatePkcePair
// assistantClient.ts — streamAssistant(request, fetchFn?, signal?): AsyncGenerator<Result<AssistantEvent>> (NDJSON reader)
// assistantHistoryUtils.ts — pushPanelEntry, popPanelEntry (back-gesture entry for the open panel)
```

---

## File Organization Conventions

```
shared/               ← contracts and tool schemas imported by both the Worker and the client
worker/               ← Cloudflare Worker: index.ts entry, assistant/ (endpoint, prompt, stream), gate/, tools/
tests/                ← Vitest tests, mirroring src/, worker/ and shared/ (worker tests are type-checked by tsconfig.worker.json)
src/
├── components/       ← shared, reusable UI components
│   └── assistant/    ← floating assistant button, panel, transcript, input, approval card
├── contexts/         ← React.createContext definitions only
├── providers/        ← context provider components
├── hooks/            ← custom hooks (data access + UI behavior)
├── data/             ← Dexie db, schemas, constants, data-types
├── types/            ← shared types used across features
├── helpers/          ← domain logic (session grouping, stats, charts)
├── utilities/        ← pure utility functions (dates, formatting, results)
├── pages/
│   ├── layout/       ← app shell (header, bottom tab bar)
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
