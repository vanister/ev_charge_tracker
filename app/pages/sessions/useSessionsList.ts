import { useMemo, useState } from 'react';
import type { Result } from '../../../shared/result-types';
import {
  createLocationMap,
  createVehicleMap,
  filterSessions,
  groupSessionsByDate
} from '../../helpers/sessionHelpers';
import { useImmerState } from '../../hooks/useImmerState';
import { useLiveSessions } from '../../hooks/useLiveSessions';
import { useVehiclesAndLocations } from '../../hooks/useVehiclesAndLocations';
import { useSessions } from '../../hooks/useSessions';
import { useUserPreferences } from '../../hooks/useUserPreferences';
import type { TimeFilterValue } from '../../types/shared-types';

type SessionsListState = {
  selectedVehicleId: string | undefined;
  selectedLocationId: string | undefined;
  selectedTimeRange: TimeFilterValue;
};

const DEFAULT_TIME_RANGE: TimeFilterValue = '7d';

// Filters are saved to preferences on every change, so the list reopens the way the user left it
export function useSessionsList() {
  const { preferences, updatePreferences } = useUserPreferences();
  const { activeVehicles, activeLocations } = useVehiclesAndLocations();
  const { deleteSession } = useSessions();
  const { sessions: allSessions, isLoading, loadedAt } = useLiveSessions();
  // A saved filter whose vehicle or location was deleted falls back to all
  const [state, setState] = useImmerState<SessionsListState>(() => ({
    selectedVehicleId: activeVehicles.find((v) => v.id === preferences.sessionsFilterVehicleId)?.id,
    selectedLocationId: activeLocations.find((l) => l.id === preferences.sessionsFilterLocationId)
      ?.id,
    selectedTimeRange:
      (preferences.sessionsFilterTimeRange as TimeFilterValue) ?? DEFAULT_TIME_RANGE
  }));
  const [filtersIsOpen, setFiltersIsOpen] = useState(preferences.sessionsFilterIsOpen ?? true);

  const sessions = useMemo(
    () =>
      filterSessions(
        allSessions,
        {
          vehicleId: state.selectedVehicleId,
          locationId: state.selectedLocationId,
          range: state.selectedTimeRange
        },
        loadedAt
      ),
    [
      allSessions,
      loadedAt,
      state.selectedVehicleId,
      state.selectedLocationId,
      state.selectedTimeRange
    ]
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

  const changeVehicle = (id: string | undefined) => {
    setState((draft) => {
      draft.selectedVehicleId = id;
    });
    updatePreferences({ sessionsFilterVehicleId: id });
  };

  const changeLocation = (id: string | undefined) => {
    setState((draft) => {
      draft.selectedLocationId = id;
    });
    updatePreferences({ sessionsFilterLocationId: id });
  };

  const changeTimeRange = (value: TimeFilterValue) => {
    setState((draft) => {
      draft.selectedTimeRange = value;
    });
    updatePreferences({ sessionsFilterTimeRange: value });
  };

  const clearFilters = () => {
    setState((draft) => {
      draft.selectedVehicleId = undefined;
      draft.selectedLocationId = undefined;
    });
    updatePreferences({ sessionsFilterVehicleId: undefined, sessionsFilterLocationId: undefined });
  };

  return {
    vehicles: activeVehicles,
    locations: activeLocations,
    sessions,
    sessionsByDate,
    selectedVehicleId: state.selectedVehicleId,
    selectedLocationId: state.selectedLocationId,
    selectedTimeRange: state.selectedTimeRange,
    hasActiveFilters: !!state.selectedVehicleId || !!state.selectedLocationId,
    hasTimeRangeFilter: state.selectedTimeRange !== 'all',
    isLoading,
    hasAnySessions: allSessions.length > 0,
    filtersIsOpen,
    removeSession,
    toggleFilters,
    changeVehicle,
    changeLocation,
    changeTimeRange,
    clearFilters
  };
}
