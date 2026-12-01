import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Result } from '../../../shared/result-types';
import type { ChargingSessionRecord } from '../../data/data-types';
import {
  createLocationMap,
  createVehicleMap,
  groupSessionsByDate
} from '../../helpers/sessionHelpers';
import { useAssistantContext } from '../../hooks/useAssistantContext';
import { useImmerState } from '../../hooks/useImmerState';
import { useVehiclesAndLocations } from '../../hooks/useVehiclesAndLocations';
import { useSessions } from '../../hooks/useSessions';
import { useUserPreferences } from '../../hooks/useUserPreferences';
import type { TimeFilterValue } from '../../types/shared-types';
import { getDateRangeForTimeFilter } from '../../utilities/dateUtils';

type SessionsListState = {
  selectedVehicleId: string | undefined;
  selectedLocationId: string | undefined;
  selectedTimeRange: TimeFilterValue;
  isLoading: boolean;
  sessions: ChargingSessionRecord[];
  hasAnySessions: boolean;
};

const DEFAULT_TIME_RANGE: TimeFilterValue = '7d';

// Filters are saved to preferences on every change, so the list reopens the way the user left it
export function useSessionsList() {
  const { preferences, updatePreferences } = useUserPreferences();
  const { activeVehicles, activeLocations } = useVehiclesAndLocations();
  const { getSessionList, deleteSession, hasAnySessions } = useSessions();
  // Changes after the assistant saves an approved session, so the list reloads
  const { approvedCount } = useAssistantContext();
  // A saved filter whose vehicle or location was deleted falls back to all
  const [state, setState] = useImmerState<SessionsListState>(() => ({
    selectedVehicleId: activeVehicles.find((v) => v.id === preferences.sessionsFilterVehicleId)?.id,
    selectedLocationId: activeLocations.find((l) => l.id === preferences.sessionsFilterLocationId)
      ?.id,
    selectedTimeRange:
      (preferences.sessionsFilterTimeRange as TimeFilterValue) ?? DEFAULT_TIME_RANGE,
    isLoading: true,
    sessions: [],
    hasAnySessions: false
  }));
  const [filtersIsOpen, setFiltersIsOpen] = useState(preferences.sessionsFilterIsOpen ?? true);

  const sessionsByDate = useMemo(
    () =>
      groupSessionsByDate(
        state.sessions,
        createVehicleMap(activeVehicles),
        createLocationMap(activeLocations)
      ),
    [state.sessions, activeVehicles, activeLocations]
  );

  useEffect(() => {
    // Set when the filters change again, so a slower earlier query can't overwrite newer results
    let isStale = false;

    const loadSessions = async () => {
      try {
        const result = await getSessionList({
          vehicleId: state.selectedVehicleId,
          locationId: state.selectedLocationId,
          dateRange: getDateRangeForTimeFilter(state.selectedTimeRange)
        });

        if (result.success && !isStale) {
          setState((draft) => {
            draft.sessions = result.data;
          });
        }
      } finally {
        if (!isStale) {
          setState((draft) => {
            draft.isLoading = false;
          });
        }
      }
    };

    loadSessions();

    return () => {
      isStale = true;
    };
  }, [
    getSessionList,
    state.selectedVehicleId,
    state.selectedLocationId,
    state.selectedTimeRange,
    approvedCount,
    setState
  ]);

  // Tells "no sessions exist" apart from "no sessions match the filters"
  const refreshHasAnySessions = useCallback(async () => {
    const result = await hasAnySessions();

    if (result.success) {
      setState((draft) => {
        draft.hasAnySessions = result.data;
      });
    }
  }, [hasAnySessions, setState]);

  useEffect(() => {
    refreshHasAnySessions();
  }, [refreshHasAnySessions, approvedCount]);

  const removeSession = async (id: string): Promise<Result<void>> => {
    const result = await deleteSession(id);

    if (!result.success) {
      return result;
    }

    setState((draft) => {
      draft.sessions = draft.sessions.filter((s) => s.id !== id);
    });
    // The last session may be gone, which switches the page to its "no sessions yet" state
    await refreshHasAnySessions();

    return result;
  };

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
    sessions: state.sessions,
    sessionsByDate,
    selectedVehicleId: state.selectedVehicleId,
    selectedLocationId: state.selectedLocationId,
    selectedTimeRange: state.selectedTimeRange,
    hasActiveFilters: !!state.selectedVehicleId || !!state.selectedLocationId,
    hasTimeRangeFilter: state.selectedTimeRange !== 'all',
    isLoading: state.isLoading,
    hasAnySessions: state.hasAnySessions,
    filtersIsOpen,
    removeSession,
    toggleFilters,
    changeVehicle,
    changeLocation,
    changeTimeRange,
    clearFilters
  };
}
