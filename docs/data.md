# Data

[← Architecture index](../ARCHITECTURE.md)

## Database (Dexie v4, IndexedDB)

All data is local; the assistant Worker never sees it. The single database instance is provided via `DatabaseProvider` and consumed exclusively through hooks (never import `db` directly in components).

**Tables and indexes:**

| Table                | Primary Key | Indexes                                                         |
| -------------------- | ----------- | --------------------------------------------------------------- |
| `vehicles`           | `id`        | `isActive`, `createdAt`                                         |
| `sessions`           | `id`        | `vehicleId`, `locationId`, `chargedAt`, `[vehicleId+chargedAt]` |
| `locations`          | `id`        | `isActive`, `createdAt`, `order`                                |
| `settings`           | `key`       | —                                                               |
| `systemConfig`       | `key`       | —                                                               |
| `maintenanceRecords` | `id`        | `vehicleId`, `servicedAt`, `[vehicleId+servicedAt]`             |

## Entity schemas (Zod, `app/data/schemas.ts`)

Types are inferred from the Zod schemas in `app/data/data-types.ts` and carry a `Record` suffix.

```ts
type VehicleRecord = {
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

type LocationRecord = {
  id: string;
  name: string;
  icon: IconName;
  color: string; // hex value
  defaultRate: number;
  createdAt: number;
  isActive: ActiveState;
  order?: number;
};

type ChargingSessionRecord = {
  id: string;
  vehicleId: string;
  locationId: string;
  energyKwh: number;
  ratePerKwh: number;
  costCents: number; // auto-calculated: Math.round(energyKwh * ratePerKwh * 100)
  chargedAt: number; // epoch ms
  notes?: string;
  gasPriceCents?: number; // integer, gas price when the session was logged, for the gas comparison
  odometer?: number; // integer
};

type SettingsRecord = {
  key: 'app-settings';
  onboardingComplete: boolean;
  backupReminderInterval: BackupReminderInterval; // default '3d'
  lastBackupAt?: number; // real backups and restores only, so Settings can say "Never backed up"
  backupReminderDismissedAt?: number; // also set when onboarding completes, to start the first reminder interval
  lastNotificationPushedAt?: number; // escalates backup reminders to daily
  gasPriceCents?: number; // gas comparison settings, unset until configured
  comparisonMpg?: number;
  defaultMiPerKwh?: number;
  gasSavingsThreshold?: number; // internal only, falls back to DEFAULT_GAS_SAVINGS_THRESHOLD
  dateFormat?: 'medium' | 'us-short' | 'eu-short' | 'iso';
  timeFormat?: 'auto' | '12h' | '24h' | '24h-seconds';
};

type MaintenanceRecord = {
  id: string;
  vehicleId: string;
  type: MaintenanceType;
  description?: string;
  costCents?: number;
  mileage?: number;
  serviceProvider?: string;
  servicedAt: number;
  nextDueDate?: number;
  nextDueMileage?: number;
  notes?: string;
  createdAt: number;
};

type SystemConfigRecord = {
  key: 'system-config';
  oAuthSettings: Record<OAuthProvider, ProviderConfigRecord>; // OAuth client ids for the planned sync
  oauthTokens?: Record<OAuthProvider, OAuthTokensRecord>;
  deviceId?: string; // included in sync file metadata
  lastSyncAt?: number;
};

type ActiveState = 0 | 1; // soft delete pattern
```

`db.ts` holds the Dexie schema and its upgrades (v5 backfills `gasPriceCents` on sessions, v6 moves the legacy teal location color to blue). `backup-schema.ts` defines `BackupFileSchema`, the Zod schema for the JSON backup format (the `BackupFile` type is in `app/pages/settings/settings-types.ts`). `repositories.ts` holds the reads that run outside `DatabaseProvider` or before the app is ready: `seedDefaultLocations`, `loadSettings` and `loadSystemConfig`. `liveQueries.ts` holds the Dexie `liveQuery` observers: `observeVehiclesAndLocations`, behind `VehiclesAndLocationsProvider`, and `observeSessions`, over all sessions (newest first), behind `useLiveSessions`. Pages read sessions only through `useLiveSessions()`, which returns `{ sessions, isLoading, loadedAt }` (`loadedAt` is when the data last arrived and is the `now` pages filter time ranges against, keeping render pure), shows a persistent error toast if the query fails, and updates after any write (forms, assistant, backup restore, other tabs).

## ID Generation

All entity IDs use `crypto.randomUUID()` via the `generateId()` utility in `app/utilities/dataUtils.ts`.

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

## Data hooks

All data hooks follow the same pattern: call `useDatabase()` internally, return an object of `useCallback`-wrapped async functions that return `Promise<Result<T>>`. The exceptions are noted below: `completeOnboarding`, the `localStorage`-backed `useUserPreferences`, and `useVehiclesAndLocations`, which returns live lists.

### useVehicles

```ts
function useVehicles(): {
  getVehicle(id: string): Promise<Result<VehicleRecord | undefined>>;
  createVehicle(input: CreateVehicleInput): Promise<Result<VehicleRecord>>;
  updateVehicle(id: string, input: UpdateVehicleInput): Promise<Result<VehicleRecord>>;
  deleteVehicle(id: string): Promise<Result<void>>;
}
// CreateVehicleInput = Omit<VehicleRecord, 'id' | 'createdAt' | 'isActive'>
// UpdateVehicleInput = Partial<Omit<VehicleRecord, 'id' | 'createdAt'>>
// Input types defined in app/pages/settings/vehicles/vehicle-types.ts
```

### useSessions

```ts
function useSessions(): {
  getSession(id: string): Promise<Result<ChargingSessionRecord | undefined>>;
  listSessions(): Promise<Result<ChargingSessionRecord[]>>;
  createSession(input: CreateSessionInput): Promise<Result<ChargingSessionRecord>>;
  updateSession(id: string, input: UpdateSessionInput): Promise<Result<ChargingSessionRecord>>;
  deleteSession(id: string): Promise<Result<void>>;
}
// CreateSessionInput = Omit<ChargingSessionRecord, 'id' | 'costCents'>  (cost auto-calculated)
// UpdateSessionInput = Partial<Omit<ChargingSessionRecord, 'id'>>
// CreateSessionInput is defined in app/pages/sessions/session-types.ts, UpdateSessionInput locally in the hook file
```

### useLocations

```ts
function useLocations(): {
  getLocation(id: string): Promise<Result<LocationRecord | undefined>>;
  createLocation(loc: NewLocation): Promise<Result<LocationRecord>>;
  updateLocation(id: string, loc: UpdateLocation): Promise<Result<LocationRecord>>;
  deleteLocation(id: string): Promise<Result<void>>;
}
// NewLocation = Omit<LocationRecord, 'id' | 'createdAt' | 'isActive'>
// UpdateLocation = Partial<Omit<LocationRecord, 'id' | 'createdAt'>>
// NewLocation is defined in app/pages/settings/locationHelpers.ts, UpdateLocation locally in the hook file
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
  getSettings(): Promise<Result<SettingsRecord | undefined>>;
  updateSettings(updates: Partial<Omit<SettingsRecord, 'key'>>): Promise<Result<boolean>>;
  completeOnboarding(): Promise<void>;
}
```

### useUserPreferences

```ts
function useUserPreferences(storage?: Storage): {
  preferences: UserPreferences;
  updatePreferences(partial: Partial<UserPreferences>): void; // merges into a fresh localStorage read (mergePreferences), so another page's saved keys survive
  resetPreferences(): void;
}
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

### useVehiclesAndLocations

```ts
function useVehiclesAndLocations(): {
  vehicles: VehicleRecord[];         // all, soft-deleted included, oldest first
  activeVehicles: VehicleRecord[];
  locations: LocationRecord[];       // all, soft-deleted included, by order
  activeLocations: LocationRecord[];
}
```

Read vehicle and location lists only from here; `useVehicles` and `useLocations` keep the single-record reads and the writes. Pick `vehicles` or `locations` when records of deleted ones still need a name (maintenance list, an edited record's vehicle), the active lists otherwise.

### Other data hooks

```ts
function useBackup(): {
  exportBackup(): Promise<Result<BackupFile>>;
  readBackupFile(file: File): Promise<Result<BackupFile>>;
  restoreBackup(backup: BackupFile): Promise<Result<void>>;
};
function useResetApp(): { resetApp(): Promise<Result<void>> }; // clears every table; the caller reloads into onboarding
function useDateTimeFormat(): {
  prefs: DateTimeFormatPrefs; // from Settings, {} until loaded
  updateDateFormat(value: DateFormatValue): Promise<Result<boolean>>;
  updateTimeFormat(value: TimeFormatValue): Promise<Result<boolean>>;
};
```
