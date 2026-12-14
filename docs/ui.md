# UI

[← Architecture index](../ARCHITECTURE.md)

## Routing Structure

React Router v7 with this route tree. Every route, `/error` and `/onboarding` included, renders inside `App`, so all of them sit under its providers (see [providers.md](./providers.md)):

```
/error                                → ErrorPage
/onboarding                           → Onboarding (4-step wizard: welcome, locations, vehicle, gas comparison)

[RequireOnboarding guard]
  [Layout shell — header + tab bar]
    /                                 → Dashboard (?vehicleId&locationId&range filter)
    /sessions                         → SessionsList (?vehicleId&locationId&range filter)
    /sessions/add                     → SessionDetails (create mode)
    /sessions/:id/edit                → SessionDetails (edit mode)
    /maintenance                      → MaintenanceList (?vehicleId filter)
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

**Assistant:** the floating assistant is offered on the Sessions list (`/sessions`) and the Dashboard (`/`, once there are sessions, while `DASHBOARD_ASSISTANT_ENABLED` is on; it is off for now), which render `<Assistant assistantArea={...} />`. On Sessions it can add a session, or change one the list is showing. On the Dashboard it answers questions about the filtered charging data in a read-only `AnswerCard`.

**Bottom tabs:** Dashboard (`/`), Sessions (`/sessions`), Service (`/maintenance`), Settings (`/settings`). Vehicles are managed in the Settings Vehicles section. **Page filters:** the URL holds the whole filter of the Dashboard, Sessions and Service pages, through `usePageFilters(config)` (configs in `constants.ts`). A URL with any supported key is the filter, and a missing `range` means `all`. A URL with none is seeded once (history replace) from the page's saved preferences, and every filter change replaces the URL entry and saves the page's preference keys (`dashboardFilter*`, `sessionsFilter*`, `maintenanceFilterVehicleId`). Unknown or inactive ids and bad ranges are dropped, so the page widens to all. The wrench link on each vehicle opens Service with `?vehicleId=`; Service does not apply the vehicle filter while only one vehicle is active, though the URL and preference may still carry it.

## Shared Components (`app/components/`)

Reusable UI building blocks. Key contracts:

| Component            | Key Props                                                    |
|----------------------|--------------------------------------------------------------|
| `Button` | `variant: 'primary' \| 'secondary' \| 'ghost' \| 'danger'`, `fullWidth?`, `type?` |
| `FormInput`          | `id`, `label`, `required?` + native input attrs              |
| `FormSelect`         | `id`, `label`, `options?: SelectOption[]` or `children`       |
| `FormTextarea`       | `id`, `label`, `required?` + native textarea attrs           |
| `Icon`               | `name: IconName`, `size?: 'sm' \| 'md' \| 'lg'`, `color?`  |
| `Section` | `title`, `children`, `action?`, `noCard?`, `cardClassName?`, `id?` |
| `SectionHeader`      | `title?`, `action?`                                           |
| `EmptyState`         | `icon?`, `title`, `message`, `actionLabel?`, `onAction?`, `buttonVariant?` |
| `Toast`              | `Toast & { onDismiss }`                                       |
| `ToastContainer`     | (none — portal-rendered)                                      |
| `ButtonRow`          | `options`, `value`, `onChange`                                 |
| `ItemListButton` | `label`, `onClick`, `variant?: 'primary' \| 'secondary' \| 'accent'`, `className?` |
| `FormFooter`         | `children` (fixed bottom container for form actions)          |
| `FileSelect`         | `accept?`, `onChange` (forwardRef)                            |
| `FilterPanel` | vehicles, locations, `filter: SessionFilter`, change callbacks, `isOpen?`, `onToggle` |
| `ExportBackupButton` | `onSuccess?`, `onError?`, `label?`, `disabled?`              |
| `RestoreBackupButton`| `onSuccess`, `onError?`, `label?`, `skipConfirm?`            |
| `FullscreenLoader`   | `header?`, `description?`                                     |
| `GenericError`       | (none — ErrorBoundary fallback)                               |
| `RequireOnboarding`  | (none — route guard, renders Outlet)                          |

The assistant's components are in [assistant.md](./assistant.md#components).

## UI hooks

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
function useNotificationPermission(): {
  permission: NotificationPermission | null; // null where notifications are unsupported
  requestPermission(): Promise<Result<NotificationPermission>>;
  isSupported: boolean;
};
function useServiceWorkerUpdate(): { needsUpdate: boolean; applyUpdate(): void };
function useServiceWorkerMessages(): void; // follows a notification click's url
```

### Page hooks

Pages with enough state keep it in a hook next to them: `useDashboardData(filter: SessionFilter)` in `pages/dashboard/` (live sessions, settings and the filter go through one `useMemo` into `buildDashboardData`; also returns `filteredSessions`), and `useSessionsList()` in `pages/sessions/` (URL filter via `usePageFilters`, live list via `filterSessions`, delete; `filterPanel` holds the props for `FilterPanel`). `usePageFilters` in `app/hooks/` returns `{ filter, setFilter(partial), clearFilters() }` for a page config. `useTabHighlight` in `pages/layout/` positions the tab bar highlight.

## Helpers (domain logic, `app/helpers/`)

```ts
// sessionHelpers.ts
createVehicleMap(vehicles: VehicleRecord[]): Map<string, VehicleRecord>
createLocationMap(locations: LocationRecord[]): Map<string, LocationRecord>
getVehicleDisplayName(vehicle: VehicleRecord): string
groupSessionsByDate(sessions, vehicleMap, locationMap): SessionsByDate
filterSessions(sessions, filter: SessionFilter, now): ChargingSessionRecord[]  // vehicle, location, range; keeps order

// filterParamHelpers.ts (pure; usePageFilters keeps only the router and effects)
resolvePageFilter(search, prefs, config, valid): { filter: FilterParams, shouldSeedUrl: boolean }
toFilterSearch(filter, keys): URLSearchParams
toPreferenceUpdate(filter, config): Partial<UserPreferences>

// dashboardHelpers.ts
buildDashboardData({ sessions, vehicles, locations, settings, filter, recentSessionsLimit, now }): DashboardData  // filtered sessions, stats, gas comparison, chart, recent sessions

// statsHelpers.ts
computeStats(sessions, locationMap, allSessions, vehicleMap, settings): SessionStats
buildRecentSessions(sessions, vehicleMap, locationMap, limit?): SessionWithMetadata[]

// chartHelpers.ts
buildChartData(sessions, locations, numDays?): ChartData
buildMonthlyChartData(sessions, locations, numMonths): ChartData
getChartNumDays(timeRange: TimeFilterValue): number
getChartNumMonths(timeRange: TimeFilterValue, sessions): number

// gasComparisonHelpers.ts
getMiPerKwh(vehicle, defaultMiPerKwh?): number
calcMpge(miPerKwh): number
calcGasCostCents(...): number
computeGasComparison(sessions, vehicle, settings): GasComparisonStats | null
computeIsGasMateriallyCheaper(...): boolean

// preferenceHelpers.ts
readPreferences(storage?): UserPreferences
writePreferences(prefs, storage?): void
clearPreferences(storage?): void
```

The assistant helpers are in [assistant.md](./assistant.md#helpers). Feature folders keep their own helpers next to the pages: `sessionFormHelpers.ts`, `maintenanceHelpers.ts`, `maintenanceFormHelpers.ts`, `locationHelpers.ts` and `vehicleHelpers.ts`.

## Utilities (pure functions, `app/utilities/`)

```ts
// dataUtils.ts — generateId(generator?: Crypto): string
// dateUtils.ts — date-fns wrappers: formatDate, formatDateTime, formatTime, formatDateGroupHeader, getDateRangeForTimeFilter, isSameDay, startOfDay, subDays, etc.
// formatUtils.ts — formatCost, formatEnergy, formatRate, formatGasPrice, formatOdometer, formatMiPerKwh, formatCostPerMile, formatMpge, formatMpg, formatBytes, formatBackupReminderInterval
// backupUtils.ts — exportBackup(db), readBackupFile(file), restoreBackup(db, backup), isBackupOverdue(...)
// themeUtils.ts — getSystemTheme, getStoredTheme, applyTheme
// notificationUtils.ts — isNotificationSupported, getNotificationPermission, requestNotificationPermission, showBackupReminderNotification
```

The assistant client (`app/clients/assistantClient.ts`) is covered in [assistant.md](./assistant.md#helpers).

## Design decisions

### URL filters and live sessions

- The URL holds the whole filter. Saved preferences only seed a URL with no filter params, so a missing key always means "all" and no sentinel value is needed.
- Full record ids in the URL: exact, no lookup, matches Service.
- Every filter change is saved to that page's preferences, whatever made it, so a page reopens with the last filter it showed.
- Manual filter changes replace the history entry, so Back leaves the page.
- One shared `usePageFilters` hook, each page's config naming its existing preference keys, so no saved-data migration.
- Sessions are read live through a liveQuery hook, and each page filters all sessions in memory with `filterSessions`, so the list, totals and assistant can't disagree.
- Rejected: dexie-react-hooks (second live-data pattern), a "sessions changed" counter (misses restore and other tabs), an app-wide sessions provider (redraws every page), filters in the Dexie query (two filter paths).
- Risks: a PWA left open overnight keeps a stale "last 7 days" window; a deleted vehicle or location in the URL silently widens to "all"; Service deep links now change its saved vehicle.

### Navigation and maintenance

- Maintenance is its own bottom tab (Service, `/maintenance`) with a cross-vehicle list. The tab bar stays at four tabs and vehicle management lives in Settings.
- Old `/vehicles` routes were removed without redirects.
- The bottom tab bar is a floating glass pill: a transparent full-width layer that passes taps through, a translucent blurred capsule, and a solid fallback where backdrop blur is unsupported.

### Gas comparison

- mi/kWh is vehicle range over battery capacity (settings fallback), MPGe is mi/kWh times 33.7, and savings is equivalent gas cost minus charging cost for the same estimated miles.
