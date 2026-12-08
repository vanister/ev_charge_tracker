import { useCallback, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  resolvePageFilter,
  toFilterSearch,
  toPreferenceUpdate
} from '../helpers/filterParamHelpers';
import { readPreferences } from '../helpers/preferenceHelpers';
import type { FilterParams, PageFilterConfig } from '../types/shared-types';
import { useUserPreferences } from './useUserPreferences';
import { useVehiclesAndLocations } from './useVehiclesAndLocations';

// The URL holds a page's whole filter, and saved preferences only fill in an empty URL.
// Configs must be module constants so the resolved filter stays stable between renders.
export function usePageFilters(config: PageFilterConfig) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { activeVehicles, activeLocations } = useVehiclesAndLocations();
  const { updatePreferences } = useUserPreferences();

  const valid = useMemo(
    () => ({
      vehicleIds: activeVehicles.map((vehicle) => vehicle.id),
      locationIds: activeLocations.map((location) => location.id)
    }),
    [activeVehicles, activeLocations]
  );

  // Preferences are read fresh and only matter while the URL has no filter, which recomputes
  // whenever the URL changes
  const resolved = useMemo(
    () => resolvePageFilter(searchParams, readPreferences(), config, valid),
    [searchParams, config, valid]
  );
  const filterSearch = toFilterSearch(resolved.filter, config.keys).toString();

  useEffect(() => {
    if (!resolved.shouldSeedUrl) {
      return;
    }

    setSearchParams(toFilterSearch(resolved.filter, config.keys), { replace: true });
  }, [resolved, config, setSearchParams]);

  // Keyed on the resulting URL so a link, the assistant or a click all save the same way
  useEffect(() => {
    updatePreferences(toPreferenceUpdate(resolved.filter, config));
    // The filter is fully described by filterSearch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterSearch, config, updatePreferences]);

  // Replacing keeps Back leaving the page instead of stepping through every filter change
  const setFilter = useCallback(
    (partial: FilterParams) =>
      setSearchParams(toFilterSearch({ ...resolved.filter, ...partial }, config.keys), {
        replace: true
      }),
    [resolved, config, setSearchParams]
  );

  const clearFilters = useCallback(
    () => setFilter({ vehicleId: undefined, locationId: undefined }),
    [setFilter]
  );

  return { filter: resolved.filter, setFilter, clearFilters };
}
