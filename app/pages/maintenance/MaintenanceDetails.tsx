import { useMemo } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { usePageConfig } from '../../hooks/usePageConfig';
import { useAddEditForm } from '../../hooks/useAddEditForm';
import { useToast } from '../../hooks/useToast';
import { useMaintenanceRecords } from '../../hooks/useMaintenanceRecords';
import { useVehiclesAndLocations } from '../../hooks/useVehiclesAndLocations';
import { AddEditFormPage } from '../../components/AddEditFormPage';
import { EmptyState } from '../../components/EmptyState';
import { MaintenanceForm } from './MaintenanceForm';
import {
  buildRecord,
  DEFAULT_MAINTENANCE_FORM_DATA,
  getDefaultDate,
  getDefaultVehicleId,
  getSelectableVehicles,
  toMaintenanceForm
} from './maintenanceFormHelpers';
import { withVehicleQuery } from './maintenanceHelpers';

export function MaintenanceDetails() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const requestedVehicleId = searchParams.get('vehicleId');
  const navigate = useNavigate();

  usePageConfig(id ? 'Edit Service Record' : 'Add Service Record', true);

  const { getMaintenanceRecord, createMaintenanceRecord, updateMaintenanceRecord } =
    useMaintenanceRecords();
  const { showToast } = useToast();
  // Every vehicle, so an edited record's soft-deleted vehicle stays selectable
  const { vehicles } = useVehiclesAndLocations();

  const loadExisting = async (recordId: string) => {
    const result = await getMaintenanceRecord(recordId);
    const values = result.success && result.data ? toMaintenanceForm(result.data) : undefined;

    return values;
  };

  const form = useAddEditForm({
    initialValues: {
      ...DEFAULT_MAINTENANCE_FORM_DATA,
      vehicleId: id ? '' : getDefaultVehicleId(vehicles, requestedVehicleId),
      servicedAt: getDefaultDate()
    },
    load: id ? () => loadExisting(id) : undefined,
    save: (values) =>
      id
        ? updateMaintenanceRecord(id, buildRecord(values))
        : createMaintenanceRecord(buildRecord(values)),
    onSaved: (values) => {
      showToast({ message: id ? 'Record updated' : 'Record added', variant: 'success' });
      // Follow the saved vehicle so the record is visible when the list was filtered
      navigate(withVehicleQuery('/maintenance', requestedVehicleId && values.vehicleId));
    }
  });

  const selectableVehicles = useMemo(
    () => getSelectableVehicles(vehicles, form.values.vehicleId),
    [vehicles, form.values.vehicleId]
  );

  const handleCancel = () => {
    navigate(withVehicleQuery('/maintenance', requestedVehicleId));
  };

  const handleAddVehicle = () => {
    navigate('/settings/vehicles/add');
  };

  if (!id && selectableVehicles.length === 0) {
    return (
      <EmptyState
        icon="car"
        title="No Vehicles Found"
        message="You need to add a vehicle before logging a service record."
        actionLabel="Add Your First Vehicle"
        onAction={handleAddVehicle}
      />
    );
  }

  return (
    <AddEditFormPage
      formId="maintenance-form"
      status={form.status}
      recordName="Record"
      backLabel="Back to Service"
      submitLabel={id ? 'Save Changes' : 'Add Record'}
      onCancel={handleCancel}
    >
      <MaintenanceForm
        id="maintenance-form"
        formData={form.values}
        vehicles={selectableVehicles}
        onChange={form.handleChange}
        onSubmit={form.handleSubmit}
        isLoading={form.status === 'saving'}
        error={form.error}
      />
    </AddEditFormPage>
  );
}
