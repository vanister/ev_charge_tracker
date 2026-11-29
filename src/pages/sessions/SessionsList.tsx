import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSessions } from '../../hooks/useSessions';
import { useVehicles } from '../../hooks/useVehicles';
import type { ChargingSessionRecord, VehicleRecord, LocationRecord as AppLocation } from '../../data/data-types';
import { useLocations } from '../../hooks/useLocations';
import { usePageConfig } from '../../hooks/usePageConfig';
import { useImmerState } from '../../hooks/useImmerState';
import { useUserPreferences } from '../../hooks/useUserPreferences';
import { useDateTimeFormat } from '../../hooks/useDateTimeFormat';
import { useToast } from '../../hooks/useToast';
import { ItemListButton } from '../../components/ItemListButton';
import { FilterPanel } from '../../components/FilterPanel';
import { SessionDateGroup } from './SessionDateGroup';
import { SessionsEmptyState } from './SessionsEmptyState';
import { useSessionAssistant } from './useSessionAssistant';
import { formatDateGroupHeader, getDateRangeForTimeFilter } from '../../utilities/dateUtils';
import { createVehicleMap, createLocationMap, groupSessionsByDate } from '../../helpers/sessionHelpers';
import type { TimeFilterValue } from '../../types/shared-types';

type SessionsListState = {
  selectedVehicleId: string | undefined;
  selectedLocationId: string | undefined;
  selectedTimeRange: TimeFilterValue;
  vehicles: VehicleRecord[];
  isLoading: boolean;
  sessions: ChargingSessionRecord[];
  locations: AppLocation[];
  hasAnySessions: boolean;
  // Bumped when the assistant saves a session, so the list reloads
  refreshKey: number;
};

const DEFAULT_STATE: SessionsListState = {
  selectedVehicleId: undefined,
  selectedLocationId: undefined,
  selectedTimeRange: '7d',
  vehicles: [],
  isLoading: true,
  sessions: [],
  locations: [],
  hasAnySessions: false,
  refreshKey: 0
};

export function SessionsList() {
  usePageConfig('Sessions');

  const navigate = useNavigate();
  const { preferences, updatePreferences } = useUserPreferences();
  const { prefs: dateTimePrefs } = useDateTimeFormat();
  const [state, setState] = useImmerState<SessionsListState>({
    ...DEFAULT_STATE,
    selectedTimeRange: (preferences.sessionsFilterTimeRange as TimeFilterValue) ?? '7d'
  });
  const [filtersIsOpen, setFiltersIsOpen] = useState(preferences.sessionsFilterIsOpen ?? true);
  const { getLocationList } = useLocations();
  const { getVehicleList } = useVehicles();
  const { showToast } = useToast();
  const { getSessionList, deleteSession, hasAnySessions } = useSessions();
  const vehicleMap = useMemo(() => createVehicleMap(state.vehicles), [state.vehicles]);
  const locationMap = useMemo(() => createLocationMap(state.locations), [state.locations]);
  const handleAssistantSaved = useCallback(() => {
    setState((draft) => {
      draft.refreshKey += 1;
      draft.hasAnySessions = true;
    });
  }, [setState]);

  useSessionAssistant({
    mode: 'list',
    vehicles: state.vehicles,
    locations: state.locations,
    preferences,
    updatePreferences,
    dateTimePrefs,
    onSaved: handleAssistantSaved
  });

  const sessionsByDate = useMemo(
    () => groupSessionsByDate(state.sessions, vehicleMap, locationMap),
    [state.sessions, vehicleMap, locationMap]
  );

  const hasActiveFilters = Boolean(state.selectedVehicleId || state.selectedLocationId);
  const hasTimeRangeFilter = state.selectedTimeRange !== 'all';
  // todo - locations and vehicles rarely change but they're fetched at the list and details page.
  //        move this into a provider at a higher level so that they only load once when the app starts
  useEffect(() => {
    const loadLocations = async () => {
      const result = await getLocationList();

      if (result.success) {
        setState((draft) => {
          draft.locations = result.data;
        });
      }
    };

    loadLocations();
  }, [getLocationList, setState]);

  useEffect(() => {
    const loadVehicles = async () => {
      const result = await getVehicleList();

      if (result.success) {
        setState((draft) => {
          draft.vehicles = result.data;
        });
      }
    };

    loadVehicles();
  }, [getVehicleList, setState]);

  // Pre-fill vehicle filter from preferences once the vehicle list is loaded
  useEffect(() => {
    if (state.vehicles.length === 0) {
      return;
    }

    setState((draft) => {
      draft.selectedVehicleId = draft.vehicles.find((v) => v.id === preferences.sessionsFilterVehicleId)?.id;
    });
    // Only run once after the vehicle list first loads; preferences are stable across this effect
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.vehicles]);

  // Pre-fill location filter from preferences once the location list is loaded
  useEffect(() => {
    if (state.locations.length === 0) {
      return;
    }

    setState((draft) => {
      draft.selectedLocationId = draft.locations.find((l) => l.id === preferences.sessionsFilterLocationId)?.id;
    });
    // Only run once after the location list first loads; preferences are stable across this effect
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.locations]);

  useEffect(() => {
    const loadSessions = async () => {
      try {
        const dateRange = getDateRangeForTimeFilter(state.selectedTimeRange);
        const result = await getSessionList({
          vehicleId: state.selectedVehicleId,
          locationId: state.selectedLocationId,
          dateRange
        });

        if (result.success) {
          setState((draft) => {
            draft.sessions = result.data;
          });
        }
      } finally {
        setState((draft) => {
          draft.isLoading = false;
        });
      }
    };

    loadSessions();
  }, [
    getSessionList,
    state.selectedVehicleId,
    state.selectedLocationId,
    state.selectedTimeRange,
    state.refreshKey,
    setState
  ]);

  // Run once on mount to distinguish "no sessions exist" from "no sessions match filter"
  useEffect(() => {
    const checkForSessions = async () => {
      const result = await hasAnySessions();

      if (result.success) {
        setState((draft) => {
          draft.hasAnySessions = result.data;
        });
      }
    };

    checkForSessions();
  }, [hasAnySessions, setState]);

  const handleEdit = (id: string) => {
    navigate(`/sessions/${id}/edit`);
  };

  const handleDelete = async (id: string) => {
    const confirmed = confirm('Are you sure you want to delete this charging session?');

    if (!confirmed) {
      return;
    }

    const result = await deleteSession(id);

    if (!result.success) {
      showToast({ message: `Failed to delete session: ${result.error}`, variant: 'error' });
      return;
    }

    setState((draft) => {
      draft.sessions = draft.sessions.filter((s) => s.id !== id);
    });
  };

  const handleAddSession = () => {
    navigate('/sessions/add');
  };

  const handleFilterToggle = () => {
    setFiltersIsOpen(!filtersIsOpen);
    updatePreferences({ sessionsFilterIsOpen: !filtersIsOpen });
  };

  const handleClearFilters = () => {
    setState((draft) => {
      draft.selectedVehicleId = undefined;
      draft.selectedLocationId = undefined;
    });
    updatePreferences({ sessionsFilterVehicleId: undefined, sessionsFilterLocationId: undefined });
  };

  const handleVehicleChange = (id: string | undefined) => {
    setState((draft) => {
      draft.selectedVehicleId = id;
    });
    updatePreferences({ sessionsFilterVehicleId: id });
  };

  const handleLocationChange = (id: string | undefined) => {
    setState((draft) => {
      draft.selectedLocationId = id;
    });
    updatePreferences({ sessionsFilterLocationId: id });
  };

  const handleTimeRangeChange = (value: TimeFilterValue) => {
    setState((draft) => {
      draft.selectedTimeRange = value;
    });
    updatePreferences({ sessionsFilterTimeRange: value });
  };

  if (!state.isLoading && !state.hasAnySessions) {
    return (
      <div className="bg-background flex flex-1 flex-col py-6">
        <SessionsEmptyState
          hasFilters={hasActiveFilters}
          hasTimeRangeFilter={false}
          onAddSession={handleAddSession}
          onClearFilters={handleClearFilters}
        />
      </div>
    );
  }

  return (
    <div className="bg-background px-4 py-6">
      <div className="mx-auto max-w-2xl">
        <FilterPanel
          vehicles={state.vehicles}
          locations={state.locations}
          selectedVehicleId={state.selectedVehicleId}
          selectedLocationId={state.selectedLocationId}
          selectedTimeRange={state.selectedTimeRange}
          onVehicleChange={handleVehicleChange}
          onLocationChange={handleLocationChange}
          onTimeRangeChange={handleTimeRangeChange}
          onClearFilters={handleClearFilters}
          isOpen={filtersIsOpen}
          onToggle={handleFilterToggle}
        />

        {sessionsByDate.length === 0 ? (
          <SessionsEmptyState
            hasFilters={hasActiveFilters}
            hasTimeRangeFilter={hasTimeRangeFilter}
            onAddSession={handleAddSession}
            onClearFilters={handleClearFilters}
          />
        ) : (
          <div>
            <ItemListButton className="mb-6" label="Add session" onClick={handleAddSession} />

            {sessionsByDate.map(([dateKey, sessionsInGroup]) => (
              <SessionDateGroup
                key={dateKey}
                date={formatDateGroupHeader(sessionsInGroup[0].session.chargedAt, dateTimePrefs)}
                sessions={sessionsInGroup}
                onEdit={handleEdit}
                onDelete={handleDelete}
                dateTimeFormatPrefs={dateTimePrefs}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
