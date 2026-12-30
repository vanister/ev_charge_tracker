# UI

[← Architecture index](../ARCHITECTURE.md)

## Routes

React Router v7. Every route renders inside `App` and its [providers](./providers.md).

```
/error, /onboarding

[RequireOnboarding → Layout with header and tab bar]
  /                                  Dashboard
  /sessions                          SessionsList
  /sessions/add, /sessions/:id/edit  SessionDetails
  /maintenance                       MaintenanceList
  /maintenance/add (?vehicleId=), /maintenance/:id/edit
  /settings                          includes Vehicles (#vehicles)
  /settings/vehicles/add, /settings/vehicles/:id/edit
  /settings/locations/:id/edit
  /settings/gas-comparison/edit
  *                                  NotFoundPage
```

- Details pages handle create and edit, decided by the `:id` param.
- Tabs are Dashboard, Sessions, Service (`/maintenance`) and Settings.
- The assistant is offered on the Sessions list only, see [assistant.md](./assistant.md).

## Page filters

Dashboard, Sessions and Service keep the whole filter in the URL through `usePageFilters(config)` (configs in `constants.ts`).

- A URL with any filter key is the filter, a missing `range` means `all`.
- A URL with none is seeded once from the page's saved preferences.
- Every change replaces the history entry and saves the preference.
- Unknown or inactive ids and bad ranges are dropped, widening to all.
- Service ignores the vehicle filter while only one vehicle is active.

## Where code lives

- **Shared components** (`app/components/`): form fields, `Button`, `Section`, `EmptyState`, `FilterPanel`, `AddEditFormPage`, toasts, loaders and backup buttons.
- **Hooks** (`app/hooks/`): theme, toasts, page config, add and edit forms (`useAddEditForm`), navigation guard, backup reminder, notifications and app updates. Data hooks are in [data.md](./data.md#data-hooks).
- **Page hooks** sit next to their page: `useDashboardData`, `useSessionsList`.
- **Domain logic** (`app/helpers/`): session grouping and filtering, stats, charts, gas comparison, filter params and preferences.
- **Utilities** (`app/utilities/`): ids, dates, formatting, backup, theme and notifications.

## Design decisions

### URL filters and live sessions

- Preferences only seed an empty URL, so a missing key always means "all" and no sentinel value is needed.
- Full record ids in the URL, exact with no lookup.
- One shared `usePageFilters` hook reusing each page's existing preference keys, so no saved-data migration.
- Manual filter changes replace the history entry, so Back leaves the page.
- Pages filter the live sessions in memory with `filterSessions`, so the list, totals and assistant can't disagree.
- Rejected: `dexie-react-hooks` (second live-data pattern), a "sessions changed" counter (misses restore and other tabs), an app-wide sessions provider (redraws every page), filtering in the Dexie query (two filter paths).
- Risks: a PWA left open overnight keeps a stale "last 7 days" window, a deleted vehicle or location in the URL silently widens to "all", and Service deep links change its saved vehicle.

### Navigation and maintenance

- Maintenance is its own tab with a cross-vehicle list. The bar stays at four tabs, so vehicles live in Settings.
- Old `/vehicles` routes were removed without redirects.
- The tab bar is a floating glass pill: a transparent layer that passes taps through, a blurred capsule, and a solid fallback without backdrop blur.

### Gas comparison

- mi/kWh is range over battery capacity (settings fallback), MPGe is mi/kWh × 33.7, and savings is equivalent gas cost minus charging cost for the same miles.
