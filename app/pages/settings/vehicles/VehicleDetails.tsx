import { useParams, useNavigate } from 'react-router-dom';
import { useVehicles } from '../../../hooks/useVehicles';
import { usePageConfig } from '../../../hooks/usePageConfig';
import { useAddEditForm } from '../../../hooks/useAddEditForm';
import { useToast } from '../../../hooks/useToast';
import { AddEditFormPage } from '../../../components/AddEditFormPage';
import { VehicleForm } from './VehicleForm';
import { DEFAULT_VEHICLE_FORM_DATA, toVehicleForm, toVehicleInput } from './vehicleHelpers';

export function VehicleDetails() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { getVehicle, createVehicle, updateVehicle } = useVehicles();
  const { showToast } = useToast();

  usePageConfig(id ? 'Edit Vehicle' : 'Add Vehicle', true);

  const loadExisting = async (vehicleId: string) => {
    const result = await getVehicle(vehicleId);
    const values = result.success && result.data ? toVehicleForm(result.data) : undefined;

    return values;
  };

  const form = useAddEditForm({
    initialValues: DEFAULT_VEHICLE_FORM_DATA,
    load: id ? () => loadExisting(id) : undefined,
    save: (values) =>
      id ? updateVehicle(id, toVehicleInput(values)) : createVehicle(toVehicleInput(values)),
    onSaved: () => {
      showToast({ message: id ? 'Vehicle updated' : 'Vehicle added', variant: 'success' });
      navigate('/settings#vehicles');
    }
  });

  return (
    <AddEditFormPage
      formId="vehicle-form"
      status={form.status}
      recordName="Vehicle"
      backLabel="Back to Settings"
      submitLabel={id ? 'Save Changes' : 'Add Vehicle'}
      onCancel={() => navigate('/settings#vehicles')}
    >
      <VehicleForm
        id="vehicle-form"
        formData={form.values}
        onChange={form.handleChange}
        onSubmit={form.handleSubmit}
        isLoading={form.status === 'saving'}
        error={form.error}
      />
    </AddEditFormPage>
  );
}
