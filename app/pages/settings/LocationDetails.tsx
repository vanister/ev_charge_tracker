import { useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useLocations } from '../../hooks/useLocations';
import { usePageConfig } from '../../hooks/usePageConfig';
import { useImmerState } from '../../hooks/useImmerState';
import { useToast } from '../../hooks/useToast';
import { Button } from '../../components/Button';
import { FormFooter } from '../../components/FormFooter';
import { LocationForm } from './LocationForm';
import {
  DEFAULT_LOCATION_FORM_DATA,
  migrateColorToHex,
  type LocationFormData
} from './locationHelpers';
import { LOCATION_COLOR_HEX } from '../../constants';
import type { IconName } from '../../types/shared-types';

type LocationDetailsState = LocationFormData & {
  isLoading: boolean;
  error: string;
  isInitialized: boolean;
  locationNotFound: boolean;
};

const DEFAULT_FORM_STATE: LocationDetailsState = {
  ...DEFAULT_LOCATION_FORM_DATA,
  isLoading: false,
  error: '',
  isInitialized: false,
  locationNotFound: false
};

export function LocationDetails() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const isEditMode = !!id;
  const { getLocation, createLocation, updateLocation } = useLocations();
  const { showToast } = useToast();

  const [formState, setFormState] = useImmerState<LocationDetailsState>({
    ...DEFAULT_FORM_STATE,
    isInitialized: !isEditMode
  });

  usePageConfig(isEditMode ? 'Edit Location' : 'Add Location', true);

  useEffect(() => {
    if (!isEditMode || formState.isInitialized) {
      return;
    }

    const loadLocation = async () => {
      if (!id) {
        setFormState((draft) => {
          draft.isInitialized = true;
        });
        return;
      }

      const result = await getLocation(id);

      if (!result.success) {
        setFormState((draft) => {
          draft.locationNotFound = true;
          draft.isInitialized = true;
        });
        return;
      }

      const location = result.data;

      if (!location) {
        setFormState((draft) => {
          draft.locationNotFound = true;
          draft.isInitialized = true;
        });
        return;
      }

      setFormState((draft) => {
        draft.name = location.name;
        draft.icon = location.icon;
        draft.color = migrateColorToHex(location.color);
        draft.defaultRate = location.defaultRate.toString();
        draft.isInitialized = true;
      });
    };

    loadLocation();
  }, [isEditMode, id, getLocation, formState.isInitialized, setFormState]);

  const handleFieldChange = (field: keyof LocationFormData, value: string) => {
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

    const locationInput = {
      name: formState.name.trim(),
      icon: (formState.icon as IconName) || 'map-pin',
      color: migrateColorToHex(formState.color || LOCATION_COLOR_HEX.blue),
      defaultRate: +formState.defaultRate || 0
    };
    const result = isEditMode
      ? await updateLocation(id!, locationInput)
      : await createLocation(locationInput);

    if (!result.success) {
      setFormState((draft) => {
        draft.error = result.error || 'Failed to save location';
        draft.isLoading = false;
      });
      return;
    }

    showToast({ message: isEditMode ? 'Location updated' : 'Location added', variant: 'success' });
    navigate('/settings');
  };

  const handleCancel = () => {
    navigate('/settings');
  };

  if (!formState.isInitialized) {
    return (
      <div className="flex min-h-100 items-center justify-center">
        <div className="text-body-secondary">Loading...</div>
      </div>
    );
  }

  if (formState.locationNotFound) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-8">
        <div className="bg-surface border-default rounded-lg border p-6 text-center">
          <p className="text-body-secondary mb-4">Location not found</p>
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
      <LocationForm
        id="location-form"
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
            form="location-form"
            type="submit"
            variant="primary"
            fullWidth
            disabled={formState.isLoading}
          >
            {formState.isLoading ? 'Saving...' : isEditMode ? 'Save Changes' : 'Add Location'}
          </Button>
        </div>
      </FormFooter>
    </div>
  );
}
