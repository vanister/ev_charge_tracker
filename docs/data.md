# Data

[← Architecture index](../ARCHITECTURE.md)

All data is local in IndexedDB (Dexie), the assistant Worker never sees the database. Components reach it only through hooks, via `DatabaseProvider`.

## Where it lives (`app/data/`)

- `db.ts`: Dexie tables, indexes and upgrades.
- `schemas.ts`, `data-types.ts`: Zod schemas and the `*Record` types inferred from them. Read these for fields.
- `backup-schema.ts`: the JSON backup format.
- `repositories.ts`: reads that run before the app is ready.
- `liveQueries.ts`: Dexie `liveQuery` observers.

## Records

| Table                | Notes                                                                                             |
| -------------------- | ------------------------------------------------------------------------------------------------- |
| `vehicles`           | Soft deleted. `icon` is any emoji or string, not an `IconName`                                    |
| `locations`          | Soft deleted. Has `defaultRate` and an optional `order`                                           |
| `sessions`           | `costCents` is calculated from `energyKwh * ratePerKwh`. `gasPriceCents` is the price at log time |
| `maintenanceRecords` | Service history per vehicle, with next due date and mileage                                       |
| `settings`           | Single `app-settings` row: onboarding, backup reminders, gas comparison, date and time format     |
| `systemConfig`       | Single `system-config` row. Its OAuth and sync fields are left over from the dropped cloud sync   |

IDs come from `generateId()` (`crypto.randomUUID()`).

`lastBackupAt` is set only by real backups and restores, so Settings can say "Never backed up". `backupReminderDismissedAt` is also set when onboarding completes, to start the first reminder interval.

## Result pattern

Fallible operations return `Result<T>` (`shared/result-types.ts`, built with `success()` and `failure()` from `shared/resultUtils.ts`) instead of throwing. Check `result.success` before reading `result.data`.

## Data hooks

Each calls `useDatabase()` and returns functions that resolve to a `Result`.

| Hook                        | Does                                                                                     |
| --------------------------- | ---------------------------------------------------------------------------------------- |
| `useVehicles`               | Get, create, update, delete one vehicle                                                  |
| `useLocations`              | Get, create, update, delete one location                                                 |
| `useSessions`               | Get, list, create, update, delete sessions                                               |
| `useLiveSessions`           | All sessions, newest first, live                                                         |
| `useVehiclesAndLocations`   | Vehicle and location lists, live                                                         |
| `useMaintenanceRecords`     | List (optionally by vehicle), get, create, update, delete                                |
| `useSettings`               | Get and update settings, `completeOnboarding`                                            |
| `useUserPreferences`        | Preferences in `localStorage`: last used ids, saved page filters, assistant opt-out      |
| `useDateTimeFormat`         | Date and time format from Settings                                                       |
| `useBackup`                 | Export, read and restore a backup file                                                   |
| `useResetApp`               | Clear every table, the caller reloads into onboarding                                    |

- Read vehicle and location lists only from `useVehiclesAndLocations`. Use `vehicles`/`locations` when deleted records still need a name, `activeVehicles`/`activeLocations` otherwise.
- Read session lists only from `useLiveSessions`. It updates after any write (forms, assistant, restore, other tabs) and returns `loadedAt`, which pages use as `now` for time filters so render stays pure.
- `updatePreferences` merges into a fresh `localStorage` read, so another page's saved keys survive.
