import { ItemListButton } from '../../components/ItemListButton';
import type { SessionsByDate } from '../../helpers/sessionHelpers';
import type { DateTimeFormatPrefs } from '../../types/shared-types';
import { formatDateGroupHeader } from '../../utilities/dateUtils';
import { SessionDateGroup } from './SessionDateGroup';

type SessionsGroupedListProps = {
  sessionsByDate: SessionsByDate;
  dateTimePrefs: DateTimeFormatPrefs;
  onAdd: () => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
};

export function SessionsGroupedList(props: SessionsGroupedListProps) {
  const { sessionsByDate, dateTimePrefs, onAdd, onEdit, onDelete } = props;

  return (
    <div className="sessions-grouped-list">
      <ItemListButton className="mb-6" label="Add session" onClick={onAdd} />

      {sessionsByDate.map(([dateKey, sessionsInGroup]) => (
        <SessionDateGroup
          key={dateKey}
          date={formatDateGroupHeader(sessionsInGroup[0].session.chargedAt, dateTimePrefs)}
          sessions={sessionsInGroup}
          onEdit={onEdit}
          onDelete={onDelete}
          dateTimeFormatPrefs={dateTimePrefs}
        />
      ))}
    </div>
  );
}
