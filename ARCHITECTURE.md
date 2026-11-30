# Architecture

Living document of shared contracts, patterns, and structure for the EV Charge Tracker codebase. Agents and contributors use this to understand what exists and how to integrate with it.

Last updated: 2026-11-30

<!-- todo - break this file up into smaller docs (providers, data, worker, assistant, conventions) linked from here -->

---

## Provider Hierarchy

Providers wrap the app in a specific order. New providers must slot into this hierarchy correctly.

```
ErrorBoundary
└── DatabaseProvider                               Dexie db instance
    └── ThemeProvider                              light, dark or system theme
        └── AppInitializationProvider              seeds defaults, loads config
            └── RouterProvider
                └── App
                    └── ToastProvider              toast notifications
                        └── ReferenceDataProvider  vehicles and locations, live
                            └── AssistantProvider  assistant state for every route, above Layout
                                └── Outlet
```

`ReferenceDataProvider` subscribes once to a Dexie `liveQuery` over vehicles and locations (`observeReferenceData` in `app/data/repositories.ts`) and renders `FullscreenLoader` until the first read, so pages can build their initial state straight from the lists. Saves anywhere show up on every page without a reload. It sits above `AssistantProvider`, which reads from it.

`AssistantProvider` sits above every route so the conversation is not tied to one page; it lasts until the user starts a new one. It lives in `App`, inside `ToastProvider`, because `Toast` renders a router `Link` and so must stay inside the router.

`LayoutConfigProvider` is rendered inside `Layout.tsx` (wraps the main content area with tab bar/header state). `Layout` wraps `<Outlet />` in `PageTransition` for the enter animation.

---

## Data Layer

### Database (Dexie v4, IndexedDB)

All data is local. The only server code is the stateless assistant Worker (see [Worker](#worker-assistant-api)), which never sees the database. The single database instance is provided via `DatabaseProvider` and consumed exclusively through hooks (never import `db` directly in components).

**Tables and indexes:**

| Table                | Primary Key | Indexes                                                         |
| -------------------- | ----------- | --------------------------------------------------------------- |
| `vehicles`           | `id`        | `isActive`, `createdAt`                                         |
| `sessions`           | `id`        | `vehicleId`, `locationId`, `chargedAt`, `[vehicleId+chargedAt]` |
| `locations`          | `id`        | `isActive`, `createdAt`, `order`                                |
| `settings`           | `key`       | —                                                               |
| `systemConfig`       | `key`       | —                                                               |
| `maintenanceRecords` | `id`        | `vehicleId`, `servicedAt`, `[vehicleId+servicedAt]`             |

### Entity Schemas (Zod, defined in `app/data/schemas.ts`)

Types are inferred from Zod schemas in `app/data/data-types.ts`:

```ts
type Vehicle = {
  id: string;
  name?: string;
  make: string;
  model: string;
  year: number; // integer
  trim?: string;
  batteryCapacity?: number;
  range?: number;
  notes?: string;
  icon: string; // emoji or custom string, NOT constrained to IconName
  createdAt: number; // epoch ms
  isActive: ActiveState;
};

type Location = {
  id: string;
  name: string;
  icon: IconName;
  color: string; // hex value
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
  costCents: number; // auto-calculated: Math.round(energyKwh * ratePerKwh * 100)
  chargedAt: number; // epoch ms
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

type ActiveState = 0 | 1; // soft delete pattern
```

### ID Generation

All entity IDs use `crypto.randomUUID()` via the `generateId()` utility in `app/utilities/dataUtils.ts`.

---

## Hook Contracts

All data hooks follow the same pattern: call `useDatabase()` internally, return an object of `useCallback`-wrapped async functions that return `Promise<Result<T>>`.

### useVehicles

```ts
function useVehicles(): {
  getVehicle(id: string): Promise<Result<Vehicle | undefined>>;
  createVehicle(input: CreateVehicleInput): Promise<Result<Vehicle>>;
  updateVehicle(id: string, input: UpdateVehicleInput): Promise<Result<Vehicle>>;
  deleteVehicle(id: string): Promise<Result<void>>;
};
// CreateVehicleInput = Omit<Vehicle, 'id' | 'createdAt' | 'isActive'>
// UpdateVehicleInput = Partial<Omit<Vehicle, 'id' | 'createdAt'>>
// Input types defined in app/pages/settings/vehicles/vehicle-types.ts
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
};
// SessionFilters = { vehicleId?: string; locationId?: string; dateRange?: { start: number; end: number } }
// CreateSessionInput = Omit<ChargingSession, 'id' | 'costCents'>  (cost auto-calculated)
// UpdateSessionInput = Partial<Omit<ChargingSession, 'id'>>
// CreateSessionInput is defined in app/pages/sessions/session-types.ts, UpdateSessionInput locally in the hook file
```

### useLocations

```ts
function useLocations(): {
  getLocation(id: string): Promise<Result<Location | undefined>>;
  createLocation(loc: NewLocation): Promise<Result<Location>>;
  updateLocation(id: string, loc: UpdateLocation): Promise<Result<Location>>;
  deleteLocation(id: string): Promise<Result<void>>;
};
// NewLocation = Omit<Location, 'id' | 'createdAt' | 'isActive'>
// UpdateLocation = Partial<Omit<Location, 'id' | 'createdAt'>>
// Input types defined in app/pages/settings/locationHelpers.ts
```

### useMaintenanceRecords

```ts
function useMaintenanceRecords(): {
  getMaintenanceRecordList(vehicleId?: string): Promise<Result<MaintenanceRecord[]>>;
  getMaintenanceRecord(id: string): Promise<Result<MaintenanceRecord | undefined>>;
  createMaintenanceRecord(input: CreateMaintenanceRecordInput): Promise<Result<MaintenanceRecord>>;
  updateMaintenanceRecord(
    id: string,
    input: UpdateMaintenanceRecordInput
  ): Promise<Result<MaintenanceRecord>>;
  deleteMaintenanceRecord(id: string): Promise<Result<void>>;
};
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
};
```

### useUserPreferences

```ts
function useUserPreferences(storage?: Storage): {
  preferences: UserPreferences;
  updatePreferences(partial: Partial<UserPreferences>): void;
  resetPreferences(): void;
};
```

`UserPreferences` is stored in `localStorage` (not IndexedDB):

```ts
type UserPreferences = {
  lastVehicleId?: string;
  lastLocationId?: string;
  recentSessionsLimit: number;
  assistantIsEnabled: boolean; // Settings > AI Assistant opt-out, default true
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

### useReferenceData

```ts
function useReferenceData(): {
  vehicles: VehicleRecord[]; // all, soft-deleted included, oldest first
  activeVehicles: VehicleRecord[];
  locations: LocationRecord[]; // all, soft-deleted included, by order
  activeLocations: LocationRecord[];
};
```

Read vehicle and location lists only from here; `useVehicles` and `useLocations` keep the single-record reads and the writes. Pick `vehicles` or `locations` when records of deleted ones still need a name (maintenance list, an edited record's vehicle), the active lists otherwise.

### UI Hooks

```ts
function useDatabase(): { db: EvChargTrackerDb };
function useAppInitialization(): { isInitialized: boolean; error: string | null };
function useTheme(): {
  theme: ThemeMode;
  resolvedTheme: 'light' | 'dark';
  updateTheme(theme: ThemeMode): Promise<void>;
};
function useLayoutConfig(): {
  title: string;
  setTitle(title: string): void;
  hideTabBar: boolean;
  setHideTabBar(value: boolean): void;
};
function useToast(): {
  toasts: Toast[];
  showToast(options: ShowToastOptions): string;
  dismissToast(id: string): void;
};
function usePageConfig(title: string, hideTabBar?: boolean): { updateTitle(title: string): void };
function useImmerState<T>(
  initialValue: T | (() => T)
): readonly [T, (updater: T | ((draft: T) => void)) => void];
function useNavigationGuard(options: { enabled: boolean; message?: string | (() => string) }): void;
function useBackupReminder(dontShow?: boolean): {
  needsReminder: boolean;
  dismissReminder(): Promise<void>;
};
function useAppUpdateAvailable(dontToast?: boolean): { needsUpdate: boolean; applyUpdate(): void };
function useScrollToHash(): void;
function useNotificationPermission(): {
  permission: NotificationPermission;
  requestPermission(): Promise<void>;
};
```

### Assistant Hooks

The assistant is an optional, online-only feature on the Sessions list. `AssistantProvider` is the single owner of its state (`useImmerState`): messages, open state, panel size, sending, disabled, and an `approvedCount` the list watches to reload. The history sent to the model is derived from `messages` on each send. The thread survives navigation and is only cleared by the panel's New conversation button or a reload. Nothing assistant-related is written to IndexedDB or `localStorage`.

```ts
function useAssistantContext(): AssistantContextValue;
// messages, isOpen, panelSize ('half' | 'full'), isSending, isDisabled, approvedCount,
// open(), close(), togglePanelSize(), newConversation(),
// send(msg, sessionsInView), approve(messageId), discard(messageId)

// Saves an approved card like the session form does: create, or update when the card has a sessionId, then last used vehicle and location (merged into a fresh read of preferences), toast
function useSaveAssistantSession(): (card: ApprovalCard) => Promise<Result<void>>;

function useOnlineStatus(): { isOnline: boolean };
```

**One round trip per message.** `send` takes the active vehicles and locations from `useReferenceData`, reads user preferences and the date format fresh (the provider outlives the pages that change them), takes the sessions the list is showing, builds the context, posts the message with the history and waits for one JSON response. A reply is shown as text. A proposal is resolved against local data into an approval card (Approve, Discard) or a short question. `toHistory` keeps only user messages that got an assistant reply, capped to the last exchanges, so each user turn is followed by the assistant's turns and a failed send leaves nothing behind. A card is sent as three turns: an assistant tool call holding the arguments the model called `proposeSession` with (its id is the card message's id), a `tool` result with the card's outcome and the fields the app filled in (last, so the `MAX_TOOL_RESULT_CHARS` clamp only trims those), then the card's text as an assistant turn, which keeps turns alternating for chat templates that expect a reply after a tool result. The model needs these to revise or refer to a proposal, and seeing its own calls in the standard tool shape keeps it from copying a text description instead of calling the tool. Replaying the raw arguments means a revision never has to turn display text (names, `$0.45/kWh`, formatted dates) back into ids and local date-times. Card states are `pending`, `approved`, `discarded` and `replaced`: a new card marks any earlier pending card replaced, so only one can be approved at a time. A reply that arrives after a new conversation started is dropped. A request times out after 30 seconds, and any unexpected error ends the send with the default notice, so the input never stays locked.

---

## Worker (assistant API)

`worker/` is the app's only server code. `wrangler.jsonc` sets `main: worker/index.ts` and the `@cloudflare/vite-plugin` builds it with the app (`dist/client` holds the static assets, `dist/evchargetracker` the Worker). Runtime types come from `@cloudflare/workers-types`; `worker/worker-types.ts` declares `Env`.

**Entry (`worker/index.ts`).** `POST /api/assistant` goes to the endpoint, any other `/api/*` returns a JSON 404, everything else falls through to `env.ASSETS.fetch`. `assets.run_worker_first` is `["/api/*"]` so static requests never wake the Worker.

**Bindings and vars** (no account id or secret is in the repo):

| Name                          | Kind          | Purpose                                                                           |
| ----------------------------- | ------------- | --------------------------------------------------------------------------------- |
| `ASSETS`                      | assets        | Static app, SPA fallback                                                          |
| `AI`                          | Workers AI    | The model call, only inside `createWorkersAiClient`                               |
| `ASSISTANT_RATE_LIMIT`        | rate limit    | Per-IP limit (10 per 60s, counted per Cloudflare location, so approximate)        |
| `ASSISTANT_ENABLED`           | var           | Kill switch. `"true"` enables. `keep_vars: true` keeps a dashboard flip on deploy |
| `ASSISTANT_MODEL`             | var, optional | Workers AI model name (default `@cf/google/gemma-4-26b-a4b-it`)                   |
| `ASSISTANT_MAX_OUTPUT_TOKENS` | var, optional | Default 512                                                                       |
| `ASSISTANT_MAX_REQUEST_BYTES` | var, optional | Default 98304                                                                     |

The optional vars are read by `readAssistantConfig(env)` (`assistantConfig.ts`) and listed in `.dev.vars.example`.

**Previews.** Pushes to `main` run `wrangler deploy`; pushes to any other branch run `wrangler preview` (Wrangler 4.135.0 or later), which creates a branch Preview with its own URL. Previews do not inherit production settings, so `wrangler.jsonc` repeats `AI`, `ASSISTANT_RATE_LIMIT` (its own namespace, so Preview traffic does not use up production limits), `ASSISTANT_ENABLED` and the privacy-safe observability settings under `previews`. Assets stay top level and apply to Previews as is.

**Request path** (`handleAssistantRequest(request, env, { model })`):

```
method check (405)
  → assistantGate          kill switch, then per-IP limit, before the body is read
  → size cap               Content-Length and the bytes actually read
  → assistantRequestSchema (zod, strict)
  → buildPrompt            system prompt + history as sent (text escaped, tool call turns as assistant tool_calls with JSON-string arguments, tool turns as role tool) + newest user turn with escaped <context>
  → ModelClient.complete   one call, no streaming, tools for the request's area only (AREAS[area])
  → toAssistantResponse    reply | proposal ({ call: ToolCall }) | error (an error carries only its code; the client has its own text)
  → JSON response
```

Every outcome except a wrong method is HTTP 200 with a JSON `AssistantResponse` and `Cache-Control: no-store`. `ErrorCode`: `invalid_request | disabled | rate_limited | quota_exhausted | model_error | unavailable`.

**Seams.**

- `ModelClient` (`modelClient.ts`): `complete(input): Promise<ModelResult>`, which yields text plus tool calls, or an error kind (`quota | capacity | model`). `createWorkersAiClient(ai, modelName)` is the only Workers AI code; `parseWorkersAiResponse` reads the documented `{ response, tool_calls }` shape and tolerates the OpenAI-style `choices` shape. Tests swap in a fake.
- Areas (`assistant/areaRegistry.ts`): `AREAS: Record<AssistantArea, AreaDefinition>`, where an `AreaDefinition` is `{ prompt, tools }` (`assistant/area-types.ts`). The prompt is an `AssistantPrompt` (`{ version, text }`) in `assistant/prompts/<area>.ts`; the tools are `ToolDefinition[]` (`{ name, description, argsSchema }`) in `tools/<area>Tools.ts`. v1 has one area, `sessions`, with one tool, `proposeSession`. `toModelTools(tools)` (`modelClient.ts`) turns the zod schemas into the model's tool format. A tool call is accepted only when its name is one of the area's tools, then its arguments are parsed with the shared `toolCallSchema`, a union keyed by `tool`, so a proposal's arguments are typed by the tool that made it.
- Adding an area: a prompt file, a tools file, one `AREAS` entry, the area in `AssistantArea` and the request schema, each new tool in `toolCallSchema`, and a client resolver for its proposals.
- Versions: each prompt carries its own `version`. Bump it when the prompt text or its area's tools change.

**Logging.** One `console.log(JSON.stringify(...))` per request with `area`, `outcome` (`reply`, `proposal` or an error code), `promptVersion` and `model`. Message text, history, context and tool arguments are never logged. Cloudflare's invocation logs are off (`observability.logs.invocation_logs: false` in `wrangler.jsonc`), so request headers, IP addresses and locations are not stored either.

**Secrets (public repo).** No secrets, tokens or account ids in code, config or tests. Worker secrets go in the Cloudflare dashboard or `wrangler secret put`; local values go in `.dev.vars` (gitignored); only `.dev.vars.example` is committed. The client bundle holds no keys and secret scanning stays on.

**Service worker.** `vite.config.ts` adds `navigateFallbackDenylist: [/^\/api\//]`, so the PWA never answers `/api/` with the SPA shell. API responses are never precached.

**Local dev.** The `AI` binding only runs remotely, so `vite dev` starts without a Cloudflare login and the assistant call fails there. Run `npm run dev:remote` (it sets `REMOTE_BINDINGS=true`) after `wrangler login` to use the real model.

### Shared types and schemas (`shared/`)

Imported by both the Worker and the client; no imports from `app/` or `worker/`.

- `assistant-types.ts`: `AssistantRequest` (`area`, `message`, `history`, `context`), `AssistantResponse` (`reply | proposal | error`, a proposal carrying a `ToolCall`), `Turn` (user text, assistant text, assistant tool call with `toolCallId` and `call`, or tool result with `toolCallId` and `text`), `SessionContext` (vehicles, locations, the sessions in view and `hasMoreSessions`, set when the list shows more than `MAX_CONTEXT_SESSIONS`), `ContextRef`, `ContextSession`, `ShortId`, `AssistantArea`. Dates are local date-time strings (`YYYY-MM-DDTHH:mm`) plus `timeZone`, never epoch ms.
- `assistant-tools.ts`: the zod schemas (`assistantRequestSchema`, `assistantResponseSchema`, `proposeSessionArgsSchema`, `toolCallSchema`), the `ToolDefinition` type (`name: ToolName`, `description`, `argsSchema`), `ToolCall`, `ToolName`, `ErrorCode`, `SHORT_ID_LENGTH` and the caps (`MAX_HISTORY_EXCHANGES`, `MAX_HISTORY_TURNS` at 4 turns per exchange, `MAX_MESSAGE_CHARS`, `MAX_ASSISTANT_TEXT_CHARS`, `MAX_TOOL_RESULT_CHARS`, `MAX_REFS`, `MAX_CONTEXT_SESSIONS`, `MAX_NAME_CHARS`, `MAX_NOTES_CHARS`). The client validates every response with `assistantResponseSchema`.
- `result-types.ts` and `resultUtils.ts`: the `Result<T>` pattern, shared by the app and the Worker.

**Short ids.** Vehicles, locations and sessions are sent with the first `SHORT_ID_LENGTH` (5) characters of their id, and the model refers to them by that id. The client accepts an id only when it has at least that many characters and starts a record's id, so a truncated id becomes a question instead of a guess, and an id it cannot find becomes a question too. Collisions are accepted for now: the first match wins.

**Where validation happens.** The Worker accepts a tool call only when the tool is one of the area's tools, then parses it once with the shared `toolCallSchema`: fields the model invents or sends as `null` are dropped, and any invalid value makes the call a `model_error`. The client checks the response shape, then checks ids and dates against local data while resolving.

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

**Assistant:** the floating assistant is offered on the Sessions list only (`/sessions`), which renders `<Assistant sessionsInView={...} />`. It can add a session, or change one the list is showing.

**Bottom tabs:** Dashboard (`/`), Sessions (`/sessions`), Service (`/maintenance`), Settings (`/settings`). Vehicles are managed in the Settings Vehicles section. The maintenance list filter is remembered in `maintenanceFilterVehicleId`; a `?vehicleId=` query param takes precedence (used by the wrench link on each vehicle).

---

## Shared Components (`app/components/`)

Reusable UI building blocks. Key contracts:

| Component             | Key Props                                                  |
| --------------------- | ---------------------------------------------------------- |
| `Button`              | `variant: 'primary' \| 'secondary'`, `fullWidth?`, `type?` |
| `FormInput`           | `id`, `label`, `required?` + native input attrs            |
| `FormSelect`          | `id`, `label`, `options?: SelectOption[]` or `children`    |
| `FormTextarea`        | `id`, `label`, `required?` + native textarea attrs         |
| `Icon`                | `name: IconName`, `size?: 'sm' \| 'md' \| 'lg'`, `color?`  |
| `IconGrid`            | `selectedIcon?`, `onIconSelect`                            |
| `Section`             | `title`, `children`, `action?`, `noCard?`, `id?`           |
| `SectionHeader`       | `title?`, `action?`                                        |
| `EmptyState`          | `icon?`, `title`, `message`, `actionLabel?`, `onAction?`   |
| `Toast`               | `Toast & { onDismiss }`                                    |
| `ToastContainer`      | (none — portal-rendered)                                   |
| `ButtonRow`           | `options`, `value`, `onChange`                             |
| `ItemListButton`      | `label`, `onClick`, `variant?`                             |
| `FormFooter`          | `children` (fixed bottom container for form actions)       |
| `FileSelect`          | `accept?`, `onChange` (forwardRef)                         |
| `SessionsFilter`      | vehicles, locations, selected IDs, time range, callbacks   |
| `ExportBackupButton`  | `onSuccess?`, `onError?`, `label?`, `disabled?`            |
| `RestoreBackupButton` | `onSuccess`, `onError?`, `label?`, `skipConfirm?`          |
| `FullscreenLoader`    | `header?`, `description?`                                  |
| `GenericError`        | (none — ErrorBoundary fallback)                            |
| `RequireOnboarding`   | (none — route guard, renders Outlet)                       |

### Assistant components (`app/components/assistant/`)

None hold business logic. Long class lists are split into `clsx` arguments by concern (position, layout, color, states). `Assistant` is portaled to `document.body`, because the page's enter animation creates a stacking context that would otherwise put the tab bar on top of the panel.

| Component             | Role                                                                                                                                                                                                                        |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Assistant`           | `sessionsInView` prop; nothing when the user turned it off in Settings or the server disabled it, the panel when open, else the button                                                                                      |
| `AssistantButton`     | Fixed button above the tab bar                                                                                                                                                                                              |
| `AssistantPanel`      | Bottom sheet at half or full height (`dvh`) that slides up on open and eases between heights (both skipped with reduced motion) and closes instantly; New conversation on the left, expand or shrink and close on the right |
| `AssistantTranscript` | `AssistantEmptyState` when empty, messages, `AssistantThinking` while sending, scrolls to the newest                                                                                                                        |
| `AssistantEmptyState` | Short guidance on what the assistant can do, with example messages                                                                                                                                                          |
| `AssistantThinking`   | Cycles through `ASSISTANT_THINKING_WORDS` every `ASSISTANT_THINKING_INTERVAL_MS`                                                                                                                                            |
| `AssistantMessage`    | One message bubble, plus its `ApprovalCard` when it has one                                                                                                                                                                 |
| `AssistantInput`      | Textarea that grows to `maxRows` (default 2), Enter sends and Shift+Enter adds a line, disabled while sending or offline                                                                                                    |
| `ApprovalCard`        | Title, `ApprovalCardRow` per field ("default" tag before the value), then `ApprovalCardActions` (Approve, Discard) or `ApprovalCardStatus` (Approved, Discarded, Replaced by a newer proposal)                              |

`index.html` sets `interactive-widget=resizes-content`, so the `dvh` heights keep the panel above the software keyboard without JS.

---

## Helpers & Utilities

### Helpers (domain logic, `app/helpers/`)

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
createMessage(role, text, extras?): AssistantMessage   // ids come from generateId()
buildAssistantRequest(message, history, context): AssistantRequest
toHistory(messages): Turn[]                            // answered user messages only, last exchanges, cards as tool call, tool result and card text
toAssistantReply(result, resolve): AssistantReply      // what a round trip shows
```

### Session assistant helpers (`app/helpers/sessionAssistantHelpers.ts`)

Named function declarations; the clock and time zone are parameters. `resolveProposal` returns a ready-to-show message, so its id is random.

```ts
toShortId(id): ShortId
buildSessionContext(data: AssistantData, now, timeZone): SessionContext
resolveProposal(args, data: AssistantData, now): AssistantMessage   // a pending card, or a question
```

Resolving: one resolver handles both actions and every session form field (vehicle, location, energy, rate, date, odometer, gas price, notes). Ids from the model need at least `SHORT_ID_LENGTH` characters and must start a record's id (case-insensitive), so a truncated id asks which one instead of picking whichever record starts with it, while a full id the model echoes still matches. The model gives rates and gas prices in dollars; gas price is stored in cents. A create fills clear defaults (last used vehicle and location, the location's default rate, now, and the Settings gas price or `DEFAULT_GAS_PRICE_CENTS`, as the form does) and marks those rows `isDefaulted` on the card, which holds ready-made `rows`; a missing energy asks "How many kWh did you add?". An update must name one of the newest `MAX_CONTEXT_SESSIONS` sessions in view, the only ones the model was shown; when the list holds more, a miss asks the user to narrow the filters. It keeps the stored value for any field the model left out, and puts the session's id on the card as `sessionId`. The card also keeps the model's `args` for the history. The card shows energy to 1 decimal and the rate as currency with 2 decimals, or 3 when the rate has a third; the saved values are not rounded.

### Utilities (pure functions, `app/utilities/`)

```ts
// dataUtils.ts — generateId(generator?: Crypto): string
// dateUtils.ts — date-fns wrappers: formatDate, formatDateTime, isSameDay, startOfDay, subDays, getDateRangeForTimeFilter, etc.
// formatUtils.ts — formatCost, formatEnergy, formatRate, formatGasPrice, formatOdometer, formatBytes, formatBackupReminderInterval
// backupUtils.ts — exportBackup, readBackupFile, restoreBackup, isBackupOverdue
// themeUtils.ts — getSystemTheme, getStoredTheme, applyTheme
// notificationUtils.ts — browser notification API helpers
// assistantClient.ts — postAssistantMessage(request, fetchFn?): Promise<Result<AssistantResponse>>
```

---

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
├── utilities/        ← pure utility functions (dates, formatting, results)
├── pages/
│   ├── layout/       ← app shell (header, bottom tab bar, page transition)
│   ├── dashboard/    ← stats, charts, recent sessions, gas comparison, maintenance summary
│   ├── sessions/     ← session list (state in useSessionsList), details/form, date grouping
│   ├── maintenance/  ← maintenance records list (vehicle filter), details/form
│   ├── settings/     ← settings, locations, backup, theme, gas comparison, notifications, assistant opt-out
│   │   └── vehicles/ ← vehicles settings section, details/form
│   └── onboarding/   ← 3-step wizard
├── App.tsx           ← root component (init check + ToastProvider)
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

---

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
