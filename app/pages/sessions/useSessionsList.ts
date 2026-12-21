import { useMemo, useState } from 'react';
import type { Result } from '../../../shared/result-types';
import {
  createLocationMap,
  createVehicleMap,
  filterSessions,
  groupSessionsByDate
} from '../../helpers/sessionHelpers';
import { usePageFilters } from '../../hooks/usePageFilters';
import { useLiveSessions } from '../../hooks/useLiveSessions';
import { useVehiclesAndLocations } from '../../hooks/useVehiclesAndLocations';
import { useSessions } from '../../hooks/useSessions';
import { useUserPreferences } from '../../hooks/useUserPreferences';
import { SESSIONS_FILTER_CONFIG } from '../../constants';
import type { TimeFilterValue } from '../../types/shared-types';

// The URL holds the filter and usePageFilters saves it, so the list reopens as the user left it
export function useSessionsList() {
  const { preferences, updatePreferences } = useUserPreferences();
  const { activeVehicles, activeLocations } = useVehiclesAndLocations();
  const { deleteSession } = useSessions();
  const { sessions: allSessions, isLoading, loadedAt } = useLiveSessions();
  const { filter, setFilter, clearFilters } = usePageFilters(SESSIONS_FILTER_CONFIG);
  const selectedTimeRange = filter.range ?? 'all';
  const [filtersIsOpen, setFiltersIsOpen] = useState(preferences.sessionsFilterIsOpen ?? true);

  const sessions = useMemo(
    () =>
      filterSessions(
        allSessions,
        {
          vehicleId: filter.vehicleId,
          locationId: filter.locationId,
          range: selectedTimeRange
        },
        loadedAt
      ),
    [allSessions, loadedAt, filter.vehicleId, filter.locationId, selectedTimeRange]
  );

  const sessionsByDate = useMemo(
    () =>
      groupSessionsByDate(
        sessions,
        createVehicleMap(activeVehicles),
        createLocationMap(activeLocations)
      ),
    [sessions, activeVehicles, activeLocations]
  );

  const removeSession = (id: string): Promise<Result<void>> => deleteSession(id);

  const toggleFilters = () => {
    setFiltersIsOpen(!filtersIsOpen);
    updatePreferences({ sessionsFilterIsOpen: !filtersIsOpen });
  };

  const changeVehicle = (vehicleId: string | undefined) => setFilter({ vehicleId });

  const changeLocation = (locationId: string | undefined) => setFilter({ locationId });

  const changeTimeRange = (range: TimeFilterValue) => setFilter({ range });

  const sessionsList = {
    sessions,
    sessionsByDate,
    hasActiveFilters: !!filter.vehicleId || !!filter.locationId,
    hasTimeRangeFilter: selectedTimeRange !== 'all',
    isLoading,
    hasAnySessions: allSessions.length > 0,
    removeSession,
    clearFilters,
    // Everything FilterPanel needs, so the page passes it along as one piece
    filterPanel: {
      vehicles: activeVehicles,
      locations: activeLocations,
      filter: {
        vehicleId: filter.vehicleId,
        locationId: filter.locationId,
        range: selectedTimeRange
      },
      onVehicleChange: changeVehicle,
      onLocationChange: changeLocation,
      onTimeRangeChange: changeTimeRange,
      onClearFilters: clearFilters,
      isOpen: filtersIsOpen,
      onToggle: toggleFilters
    }
  };

  return sessionsList;
}
