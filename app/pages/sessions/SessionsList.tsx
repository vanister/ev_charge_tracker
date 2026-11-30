import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSessions } from '../../hooks/useSessions';
import type { ChargingSessionRecord } from '../../data/data-types';
import { usePageConfig } from '../../hooks/usePageConfig';
import { useVehiclesAndLocations } from '../../hooks/useVehiclesAndLocations';
import { useImmerState } from '../../hooks/useImmerState';
import { useUserPreferences } from '../../hooks/useUserPreferences';
import { useDateTimeFormat } from '../../hooks/useDateTimeFormat';
import { useToast } from '../../hooks/useToast';
import { useAssistantContext } from '../../hooks/useAssistantContext';
import { Assistant } from '../../components/assistant/Assistant';
import { ItemListButton } from '../../components/ItemListButton';
import { FilterPanel } from '../../components/FilterPanel';
import { SessionDateGroup } from './SessionDateGroup';
import { SessionsEmptyState } from './SessionsEmptyState';
import { formatDateGroupHeader, getDateRangeForTimeFilter } from '../../utilities/dateUtils';
import {
  createVehicleMap,
  createLocationMap,
  groupSessionsByDate
} from '../../helpers/sessionHelpers';
import type { TimeFilterValue } from '../../types/shared-types';

// todo - needs TLC. This page has grown too large, so split its state, effects and assistant wiring into hooks
type SessionsListState = {
  selectedVehicleId: string | undefined;
  selectedLocationId: string | undefined;
  selectedTimeRange: TimeFilterValue;
  isLoading: boolean;
  sessions: ChargingSessionRecord[];
  hasAnySessions: boolean;
};

const DEFAULT_STATE: SessionsListState = {
  selectedVehicleId: undefined,
  selectedLocationId: undefined,
  selectedTimeRange: '7d',
  isLoading: true,
  sessions: [],
  hasAnySessions: false
};

export function SessionsList() {
  usePageConfig('Sessions');

  const navigate = useNavigate();
  const { preferences, updatePreferences } = useUserPreferences();
  const { prefs: dateTimePrefs } = useDateTimeFormat();
  const { activeVehicles, activeLocations } = useVehiclesAndLocations();
  // A saved filter whose vehicle or location was deleted falls back to all
  const [state, setState] = useImmerState<SessionsListState>(() => ({
    ...DEFAULT_STATE,
    selectedVehicleId: activeVehicles.find((v) => v.id === preferences.sessionsFilterVehicleId)?.id,
    selectedLocationId: activeLocations.find((l) => l.id === preferences.sessionsFilterLocationId)
      ?.id,
    selectedTimeRange: (preferences.sessionsFilterTimeRange as TimeFilterValue) ?? '7d'
  }));
  const [filtersIsOpen, setFiltersIsOpen] = useState(preferences.sessionsFilterIsOpen ?? true);
  const { showToast } = useToast();
  const { getSessionList, deleteSession, hasAnySessions } = useSessions();
  // Changes after the assistant saves an approved session, so the list below reloads
  const { approvedCount } = useAssistantContext();
  const vehicleMap = useMemo(() => createVehicleMap(activeVehicles), [activeVehicles]);
  const locationMap = useMemo(() => createLocationMap(activeLocations), [activeLocations]);
  const sessionsByDate = useMemo(
    () => groupSessionsByDate(state.sessions, vehicleMap, locationMap),
    [state.sessions, vehicleMap, locationMap]
  );

  const hasActiveFilters = Boolean(state.selectedVehicleId || state.selectedLocationId);
  const hasTimeRangeFilter = state.selectedTimeRange !== 'all';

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
    approvedCount,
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
  }, [hasAnySessions, approvedCount, setState]);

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
        <Assistant sessionsInView={state.sessions} />
      </div>
    );
  }

  return (
    <div className="bg-background px-4 py-6">
      <div className="mx-auto max-w-2xl">
        <FilterPanel
          vehicles={activeVehicles}
          locations={activeLocations}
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
      <Assistant sessionsInView={state.sessions} />
    </div>
  );
}
