import { useNavigate } from 'react-router-dom';
import { Assistant } from '../../components/assistant/Assistant';
import { FilterPanel } from '../../components/FilterPanel';
import { useDateTimeFormat } from '../../hooks/useDateTimeFormat';
import { usePageConfig } from '../../hooks/usePageConfig';
import { useToast } from '../../hooks/useToast';
import { SessionsEmptyState } from './SessionsEmptyState';
import { SessionsGroupedList } from './SessionsGroupedList';
import { useSessionsList } from './useSessionsList';

export function SessionsList() {
  usePageConfig('Sessions');

  const navigate = useNavigate();
  const { prefs: dateTimePrefs } = useDateTimeFormat();
  const { showToast } = useToast();
  const list = useSessionsList();

  const handleAddSession = () => {
    navigate('/sessions/add');
  };

  const handleEdit = (id: string) => {
    navigate(`/sessions/${id}/edit`);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this charging session?')) {
      return;
    }

    const result = await list.removeSession(id);

    if (!result.success) {
      showToast({ message: `Failed to delete session: ${result.error}`, variant: 'error' });
    }
  };

  if (!list.isLoading && !list.hasAnySessions) {
    return (
      <div className="sessions-list bg-background flex flex-1 flex-col py-6">
        <SessionsEmptyState
          hasFilters={list.hasActiveFilters}
          hasTimeRangeFilter={false}
          onAddSession={handleAddSession}
          onClearFilters={list.clearFilters}
        />
        <Assistant sessionsInView={list.sessions} />
      </div>
    );
  }

  return (
    <div className="sessions-list bg-background px-4 py-6">
      <div className="mx-auto max-w-2xl">
        <FilterPanel
          vehicles={list.vehicles}
          locations={list.locations}
          selectedVehicleId={list.selectedVehicleId}
          selectedLocationId={list.selectedLocationId}
          selectedTimeRange={list.selectedTimeRange}
          onVehicleChange={list.changeVehicle}
          onLocationChange={list.changeLocation}
          onTimeRangeChange={list.changeTimeRange}
          onClearFilters={list.clearFilters}
          isOpen={list.filtersIsOpen}
          onToggle={list.toggleFilters}
        />

        {list.sessionsByDate.length === 0 ? (
          <SessionsEmptyState
            hasFilters={list.hasActiveFilters}
            hasTimeRangeFilter={list.hasTimeRangeFilter}
            onAddSession={handleAddSession}
            onClearFilters={list.clearFilters}
          />
        ) : (
          <SessionsGroupedList
            sessionsByDate={list.sessionsByDate}
            dateTimePrefs={dateTimePrefs}
            onAdd={handleAddSession}
            onEdit={handleEdit}
            onDelete={handleDelete}
          />
        )}
      </div>
      <Assistant sessionsInView={list.sessions} />
    </div>
  );
}
