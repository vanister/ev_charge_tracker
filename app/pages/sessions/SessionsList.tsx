import { useNavigate } from 'react-router-dom';
import { Assistant } from '../../components/assistant/Assistant';
import { FilterPanel } from '../../components/FilterPanel';
import { useDateTimeFormat } from '../../hooks/useDateTimeFormat';
import { usePageConfig } from '../../hooks/usePageConfig';
import { useSessionsAssistantArea } from './useSessionsAssistantArea';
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
  const assistantArea = useSessionsAssistantArea(list.sessions);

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
        <Assistant assistantArea={assistantArea} />
      </div>
    );
  }

  return (
    <div className="sessions-list bg-background px-4 py-6">
      <div className="mx-auto max-w-2xl">
        <FilterPanel {...list.filterPanel} />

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
      <Assistant assistantArea={assistantArea} />
    </div>
  );
}
