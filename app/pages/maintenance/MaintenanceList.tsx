import { useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePageConfig } from '../../hooks/usePageConfig';
import { useDateTimeFormat } from '../../hooks/useDateTimeFormat';
import { useMaintenanceRecords } from '../../hooks/useMaintenanceRecords';
import { useVehiclesAndLocations } from '../../hooks/useVehiclesAndLocations';
import { useImmerState } from '../../hooks/useImmerState';
import { usePageFilters } from '../../hooks/usePageFilters';
import { MAINTENANCE_FILTER_CONFIG } from '../../constants';
import { ItemListButton } from '../../components/ItemListButton';
import { filterRecordsByVehicle, groupRecordsByDate, withVehicleQuery } from './maintenanceHelpers';
import { createVehicleMap, getVehicleDisplayName } from '../../helpers/sessionHelpers';
import { MaintenanceItem } from './MaintenanceItem';
import { MaintenanceEmptyState } from './MaintenanceEmptyState';
import { MaintenanceVehicleFilter } from './MaintenanceVehicleFilter';
import type { MaintenanceRecord } from '../../data/data-types';

type MaintenanceListState = {
  records: MaintenanceRecord[];
  isLoading: boolean;
};

const DEFAULT_STATE: MaintenanceListState = {
  records: [],
  isLoading: true
};

export function MaintenanceList() {
  usePageConfig('Service');

  const navigate = useNavigate();
  const { filter, setFilter } = usePageFilters(MAINTENANCE_FILTER_CONFIG);
  const { getMaintenanceRecordList, deleteMaintenanceRecord } = useMaintenanceRecords();
  const { prefs: dateTimePrefs } = useDateTimeFormat();
  // Every vehicle for the map, so records of soft-deleted vehicles still show a name
  const { vehicles, activeVehicles } = useVehiclesAndLocations();
  const [state, setState] = useImmerState<MaintenanceListState>(DEFAULT_STATE);

  const vehicleMap = useMemo(() => createVehicleMap(vehicles), [vehicles]);
  const showVehicleFilter = activeVehicles.length > 1;
  // With one vehicle there is nothing to filter, so a saved or linked vehicle is ignored
  const selectedVehicleId = showVehicleFilter ? filter.vehicleId : undefined;
  const showVehicleNames = showVehicleFilter && !selectedVehicleId;

  const visibleRecords = useMemo(
    () => filterRecordsByVehicle(state.records, selectedVehicleId),
    [state.records, selectedVehicleId]
  );
  const groups = useMemo(() => groupRecordsByDate(visibleRecords), [visibleRecords]);

  useEffect(() => {
    const load = async () => {
      const recordsResult = await getMaintenanceRecordList();

      setState((draft) => {
        if (recordsResult.success) {
          draft.records = recordsResult.data;
        }

        draft.isLoading = false;
      });
    };

    load();
  }, [getMaintenanceRecordList, setState]);

  const handleVehicleChange = (vehicleId: string | undefined) => {
    setFilter({ vehicleId });
  };

  const handleAdd = () => {
    navigate(withVehicleQuery('/maintenance/add', selectedVehicleId));
  };

  const handleEdit = (id: string) => {
    navigate(withVehicleQuery(`/maintenance/${id}/edit`, selectedVehicleId));
  };

  const handleDelete = async (id: string) => {
    const confirmed = confirm('Are you sure you want to delete this service record?');

    if (!confirmed) {
      return;
    }

    const result = await deleteMaintenanceRecord(id);

    if (!result.success) {
      alert(`Failed to delete record: ${result.error}`);
      return;
    }

    setState((draft) => {
      draft.records = draft.records.filter((r) => r.id !== id);
    });
  };

  const getRecordVehicleName = (record: MaintenanceRecord) => {
    const vehicle = vehicleMap.get(record.vehicleId);
    const recordVehicleName =
      showVehicleNames && vehicle ? getVehicleDisplayName(vehicle) : undefined;

    return recordVehicleName;
  };

  if (!state.isLoading && state.records.length === 0) {
    return (
      <div className="maintenance-list bg-background flex flex-1 flex-col py-6">
        <MaintenanceEmptyState onAdd={handleAdd} />
      </div>
    );
  }

  return (
    <div className="maintenance-list bg-background px-4 py-6">
      <div className="mx-auto max-w-2xl">
        {showVehicleFilter && (
          <MaintenanceVehicleFilter
            className="mb-4"
            vehicles={activeVehicles}
            selectedVehicleId={selectedVehicleId}
            onChange={handleVehicleChange}
          />
        )}
        <ItemListButton className="mb-6" label="Add Record" onClick={handleAdd} />
        {!state.isLoading && visibleRecords.length === 0 && (
          <p className="text-body-secondary text-center text-sm">
            No service records for this vehicle.
          </p>
        )}
        {groups.map((group) => (
          <div key={group.label} className="mb-6">
            <h3 className="text-body-secondary mb-3 px-1 text-sm font-semibold">{group.label}</h3>
            <div className="space-y-3">
              {group.records.map((record) => (
                <MaintenanceItem
                  key={record.id}
                  record={record}
                  vehicleName={getRecordVehicleName(record)}
                  onEdit={handleEdit}
                  onDelete={handleDelete}
                  dateTimeFormatPrefs={dateTimePrefs}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
