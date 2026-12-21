import { useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useVehicles } from '../../../hooks/useVehicles';
import { usePageConfig } from '../../../hooks/usePageConfig';
import { useImmerState } from '../../../hooks/useImmerState';
import { useToast } from '../../../hooks/useToast';
import { Button } from '../../../components/Button';
import { FormFooter } from '../../../components/FormFooter';
import { VehicleForm } from './VehicleForm';
import { DEFAULT_VEHICLE_FORM_DATA, type VehicleFormData } from './vehicleHelpers';

type VehicleDetailsState = VehicleFormData & {
  isLoading: boolean;
  error: string;
  isInitialized: boolean;
  vehicleNotFound: boolean;
};

const DEFAULT_FORM_STATE: VehicleDetailsState = {
  ...DEFAULT_VEHICLE_FORM_DATA,
  isLoading: false,
  error: '',
  isInitialized: false,
  vehicleNotFound: false
};

export function VehicleDetails() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const isEditMode = !!id;
  const { getVehicle, createVehicle, updateVehicle } = useVehicles();
  const { showToast } = useToast();

  const [formState, setFormState] = useImmerState<VehicleDetailsState>({
    ...DEFAULT_FORM_STATE,
    isInitialized: !isEditMode
  });

  usePageConfig(isEditMode ? 'Edit Vehicle' : 'Add Vehicle', true);

  useEffect(() => {
    if (!isEditMode || formState.isInitialized) {
      return;
    }

    const loadVehicle = async () => {
      if (!id) {
        setFormState((draft) => {
          draft.isInitialized = true;
        });
        return;
      }

      const result = await getVehicle(id);

      if (!result.success) {
        setFormState((draft) => {
          draft.vehicleNotFound = true;
          draft.isInitialized = true;
        });
        return;
      }

      const vehicle = result.data;

      if (!vehicle) {
        setFormState((draft) => {
          draft.vehicleNotFound = true;
          draft.isInitialized = true;
        });
        return;
      }

      setFormState((draft) => {
        draft.year = vehicle.year.toString();
        draft.make = vehicle.make;
        draft.model = vehicle.model;
        draft.name = vehicle.name || '';
        draft.trim = vehicle.trim || '';
        draft.batteryCapacity = vehicle.batteryCapacity?.toString() || '';
        draft.range = vehicle.range?.toString() || '';
        draft.notes = vehicle.notes || '';
        draft.isInitialized = true;
      });
    };

    loadVehicle();
  }, [isEditMode, id, getVehicle, formState.isInitialized, setFormState]);

  const handleFieldChange = (field: keyof VehicleFormData, value: string) => {
    setFormState((draft) => {
      draft[field] = value;
      draft.error = '';
    });
  };

  const handleSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();

    setFormState((draft) => {
      draft.isLoading = true;
      draft.error = '';
    });

    const batteryCapacity = parseInt(formState.batteryCapacity, 10);
    const range = parseInt(formState.range, 10);

    const vehicleInput = {
      year: parseInt(formState.year, 10),
      make: formState.make.trim(),
      model: formState.model.trim(),
      name: formState.name.trim() || undefined,
      trim: formState.trim.trim() || undefined,
      batteryCapacity: !isNaN(batteryCapacity) && batteryCapacity > 0 ? batteryCapacity : undefined,
      range: !isNaN(range) && range > 0 ? range : undefined,
      notes: formState.notes.trim() || undefined,
      icon: '🚗'
    };

    const result = isEditMode
      ? await updateVehicle(id!, vehicleInput)
      : await createVehicle(vehicleInput);

    if (!result.success) {
      setFormState((draft) => {
        draft.error = result.error || 'Failed to save vehicle';
        draft.isLoading = false;
      });
      return;
    }

    showToast({ message: isEditMode ? 'Vehicle updated' : 'Vehicle added', variant: 'success' });
    navigate('/settings#vehicles');
  };

  const handleCancel = () => {
    navigate('/settings#vehicles');
  };

  if (!formState.isInitialized) {
    return (
      <div className="flex min-h-100 items-center justify-center">
        <div className="text-body-secondary">Loading...</div>
      </div>
    );
  }

  if (formState.vehicleNotFound) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-8">
        <div className="bg-surface border-default rounded-lg border p-6 text-center">
          <p className="text-body-secondary mb-4">Vehicle not found</p>
          <button
            onClick={handleCancel}
            className="text-primary hover:text-primary-hover font-medium"
          >
            Back to Settings
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 pt-8 pb-20">
      <VehicleForm
        id="vehicle-form"
        formData={formState}
        onChange={handleFieldChange}
        onSubmit={handleSubmit}
        isLoading={formState.isLoading}
        error={formState.error}
      />

      <FormFooter>
        <div className="flex gap-3">
          <Button
            type="button"
            variant="secondary"
            fullWidth
            onClick={handleCancel}
            disabled={formState.isLoading}
          >
            Cancel
          </Button>
          <Button
            form="vehicle-form"
            type="submit"
            variant="primary"
            fullWidth
            disabled={formState.isLoading}
          >
            {formState.isLoading ? 'Saving...' : isEditMode ? 'Save Changes' : 'Add Vehicle'}
          </Button>
        </div>
      </FormFooter>
    </div>
  );
}
