# URL Filters and Live Sessions

**Status:** Built. Historical plan; the current code is described in [UI](../architecture/ui.md) and [Data](../architecture/data.md).

Page filters live in the URL, so anything (the user, a link, later the assistant) can set them by navigating, and session lists update live after any save.

Assumptions:

- Pages in scope: Dashboard and Sessions (vehicle, location, time range), and Service (vehicle only, already reads `?vehicleId`).
- Saved preferences stay as the default: URL params win when present, preferences fill in when absent.
- State stays in React context; no new state library.
- The assistant's `setFilters` tool is a later design; this one only makes filters settable by URL.
- Local-only PWA: URLs are not a sharing feature.

## Sequence

Two flows: a filter change goes through the URL, and data reaches the page through a live query.

### Filter change and live read

```mermaid
sequenceDiagram
  title Filter change and live read
  actor U as User or assistant
  participant R as Router (URL)
  participant H as usePageFilters
  participant P as Prefs (localStorage)
  participant L as useLiveSessions
  participant DB as Dexie liveQuery
  U->>R: navigate /sessions?locationId=..&range=3m
  R->>H: params
  H->>H: validate against active vehicles and locations
  H->>P: save page prefs
  L->>DB: subscribe (all sessions)
  DB-->>L: sessions, again on any write
  L-->>H: page applies filterSessions(sessions, filter, now)
```

### Arrival without params

```mermaid
sequenceDiagram
  title Arrival without filter params
  actor U as User
  participant R as Router (URL)
  participant H as usePageFilters
  participant P as Prefs (localStorage)
  U->>R: tab bar to /sessions
  R->>H: no filter params
  H->>P: read saved filter
  H->>R: replace URL with saved filter
```

## Components

**Filters**

- `usePageFilters` (hook): reads `FilterParams` from the URL, validates them against active vehicles and locations, seeds an empty URL from the page's saved preferences (history replace), and on change replaces the URL and saves preferences.
- `PageFilterConfig` (config): per page, the keys it supports, its default range, and its existing preference keys.
- Filter panel open or closed stays a preference, not a URL param: it is layout, not data.

**Live sessions**

- `observeSessions` (data helper): a liveQuery over all sessions, newest first, next to `observeVehiclesAndLocations`.
- `useLiveSessions` (hook): subscribes per page, returns all sessions, a loading flag and when they last arrived (`loadedAt`); an error shows the persistent toast, like vehicles and locations.
- `filterSessions` (helper): the one filter for vehicle, location and time range, used by Sessions, Dashboard and later the assistant.
- `approvedCount` (assistant state): removed; lists update from the live query.

## Contracts

**FilterParams.** The URL query every filtered page reads and the assistant will write. Once a page has loaded, the URL holds its whole filter: a missing key means "all".

```typescript
FilterParams = {
  vehicleId?: uuid         // full id, as ?vehicleId on Service today
  locationId?: uuid        // Dashboard and Sessions only
  range?: TimeFilterValue  // '7d' | '14d' | '31d' | '3m' | '6m' | '12m' | 'all'
}
// a page reads only the keys it supports
// an unknown or inactive id, or a bad range, is dropped as if absent
```

**Filter hook.** Every filtered page uses it; nothing else writes filter preferences.

```typescript
PageFilterConfig = {
  keys: ('vehicleId' | 'locationId' | 'range')[]
  defaultRange?: TimeFilterValue
  prefKeys: { vehicleId?, locationId?, range? }  // existing UserPreferences keys
}

usePageFilters(config) -> {
  filter: FilterParams        // validated, always complete for the page's keys
  setFilter(partial)          // replace URL entry, save prefs
  clearFilters()              // drops vehicle and location, keeps range
}
```

**Live sessions.** Pages read sessions only through the hook; nothing else subscribes.

```typescript
observeSessions(db) -> Observable<ChargingSessionRecord[]>   // all, newest first

useLiveSessions() -> { sessions, isLoading, loadedAt }
// loadedAt = when the sessions last arrived; pages pass it as `now` to filterSessions

filterSessions(sessions, filter: SessionFilter, now) -> ChargingSessionRecord[]
// hasAnySessions = sessions.length > 0, before filtering
```

## Decisions

- **The URL holds the whole filter; preferences only seed a URL with no filter params.** On arrival without params the page replaces the URL with the saved filter, so from then on a missing key always means "all" and no special values are needed.
- **Full record ids in the URL.** Exact, no lookup, matches Service today; readability does not matter for a local-only app.
- **Every URL filter change is saved to that page's preferences, whatever made it.** Manual, assistant or link: the page reopens with the last filter it showed, as today.
- **Manual filter changes replace the history entry.** Back leaves the page instead of stepping through filters.
- **One shared filter hook, each page's config naming its existing preference keys.** No saved-data migration, and the URL, validation and save logic lives once.
- **Session reads are live through a liveQuery helper and hook, like vehicles and locations.** No new package; catches forms, the assistant, backup restore and other tabs; `approvedCount` is removed.
- **Each page watches all sessions and filters in memory with one shared helper.** The list, the totals and the assistant can't disagree; about 700 sessions a year filters instantly.
- **Two PRs: live reads first, then URL filters on all three pages.** Live reads don't depend on the URL work, each PR ships alone, and both land before the Dashboard assistant build.

## Rejected

- **Missing key means the saved preference.** Clearing a filter, or the assistant asking for "all", would need a sentinel like `vehicleId=all`.
- **Missing key means all, preferences never used.** Every page would forget its filters on return, a regression.
- **Save only manual changes to preferences.** Protects the user's picks from one assistant question, but a page that changes on return without a touch reads as a bug.
- **Reshape preferences into a per-page filters map.** Cleaner data, but needs a one-time migration on installed PWAs just to rename keys.
- **A filter hook per page.** Repeats the same logic three times.
- **dexie-react-hooks.** Less code, but a new package and a second live-data pattern.
- **One-off reads plus a shared "sessions changed" counter.** Every write path must bump it, and it misses backup restore and other tabs.
- **An app-wide sessions provider.** Every page, Settings included, would hold and redraw on all sessions.
- **Filters pushed into the Dexie query.** Scales further, but keeps two filter paths for no gain at this size.
- **One PR.** Bigger review, and a filter bug would hold back live reads.
- **Service in its own PR.** Its change is small; a third PR is mostly overhead.

## Risks

- **URL and preferences loop.** Seeding from prefs and saving to prefs could re-trigger each other and spam history replaces. Mitigation: seed only when the URL has no filter params; unit test the seed and save paths.
- **Time window stops sliding.** A PWA left open overnight keeps "last 7 days" anchored to when data last changed. Monitor; if noticed, recompute `now` when the app becomes visible.
- **Deep links now change saved filters.** Service's link from a vehicle page will update its saved vehicle, a small behavior change. Monitor for confusion.
- **Stale ids.** A URL or saved filter naming a deleted vehicle or location is dropped as "all", so the page silently widens. Mitigation: same fallback as Service today; covered by tests.
