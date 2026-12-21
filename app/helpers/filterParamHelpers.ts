import { TIME_FILTER_OPTIONS } from '../constants';
import type { UserPreferences } from '../types/preference-types';
import type { FilterKey, FilterParams, PageFilterConfig } from '../types/shared-types';

// The URL order is fixed so the same filter always produces the same string
const FILTER_KEY_ORDER: FilterKey[] = ['vehicleId', 'locationId', 'range'];

export type ValidFilterIds = { vehicleIds: string[]; locationIds: string[] };

export type ResolvedPageFilter = { filter: FilterParams; shouldSeedUrl: boolean };

export function hasFilterParams(search: URLSearchParams, keys: FilterKey[]): boolean {
  const hasParams = keys.some((key) => search.has(key));

  return hasParams;
}

export function parseFilterParams(
  read: (key: FilterKey) => string | undefined,
  config: PageFilterConfig,
  valid: ValidFilterIds
): FilterParams {
  const vehicleId = config.keys.includes('vehicleId') ? read('vehicleId') : undefined;
  const locationId = config.keys.includes('locationId') ? read('locationId') : undefined;
  const range = config.keys.includes('range') ? read('range') : undefined;

  // An unknown or inactive id or a bad range is dropped, so the page widens instead of failing
  const filterParams: FilterParams = {
    vehicleId: vehicleId && valid.vehicleIds.includes(vehicleId) ? vehicleId : undefined,
    locationId: locationId && valid.locationIds.includes(locationId) ? locationId : undefined,
    range: TIME_FILTER_OPTIONS.find((option) => option.value === range)?.value
  };

  return filterParams;
}

export function resolvePageFilter(
  search: URLSearchParams,
  prefs: UserPreferences,
  config: PageFilterConfig,
  valid: ValidFilterIds
): ResolvedPageFilter {
  if (hasFilterParams(search, config.keys)) {
    const parsed = parseFilterParams((key) => search.get(key) ?? undefined, config, valid);

    // Once the URL holds a filter, a missing range means all, never the saved range
    return { filter: withRange(parsed, config, 'all'), shouldSeedUrl: false };
  }

  const parsed = parseFilterParams(
    (key) => {
      const prefKey = config.prefKeys[key];

      return prefKey ? (prefs[prefKey] as string | undefined) : undefined;
    },
    config,
    valid
  );
  const filter = withRange(parsed, config, config.defaultRange);

  const pageFilter: ResolvedPageFilter = {
    filter,
    shouldSeedUrl: Object.values(filter).some((value) => !!value)
  };

  return pageFilter;
}

export function toFilterSearch(filter: FilterParams, keys: FilterKey[]): URLSearchParams {
  const entries = FILTER_KEY_ORDER.filter((key) => keys.includes(key)).flatMap((key) => {
    const value = filter[key];

    const entry = value ? [[key, value] as [string, string]] : [];

    return entry;
  });

  const filterSearch = new URLSearchParams(entries);

  return filterSearch;
}

export function toPreferenceUpdate(
  filter: FilterParams,
  config: PageFilterConfig
): Partial<UserPreferences> {
  const preferenceUpdate = Object.fromEntries(
    config.keys.flatMap((key) => {
      const prefKey = config.prefKeys[key];

      const entry = prefKey ? [[prefKey, filter[key]]] : [];

      return entry;
    })
  );

  return preferenceUpdate;
}

function withRange(
  filter: FilterParams,
  config: PageFilterConfig,
  fallback: FilterParams['range']
): FilterParams {
  if (!config.keys.includes('range')) {
    return filter;
  }

  const rangedFilter: FilterParams = { ...filter, range: filter.range ?? fallback };

  return rangedFilter;
}
