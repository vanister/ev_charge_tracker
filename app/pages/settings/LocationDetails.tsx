import { useParams, useNavigate } from 'react-router-dom';
import { useLocations } from '../../hooks/useLocations';
import { usePageConfig } from '../../hooks/usePageConfig';
import { useAddEditForm } from '../../hooks/useAddEditForm';
import { useToast } from '../../hooks/useToast';
import { AddEditFormPage } from '../../components/AddEditFormPage';
import { LocationForm } from './LocationForm';
import { DEFAULT_LOCATION_FORM_DATA, toLocationForm, toLocationInput } from './locationHelpers';

export function LocationDetails() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { getLocation, updateLocation } = useLocations();
  const { showToast } = useToast();

  usePageConfig('Edit Location', true);

  const loadExisting = async () => {
    const result = await getLocation(id);
    const values = result.success && result.data ? toLocationForm(result.data) : undefined;

    return values;
  };

  const form = useAddEditForm({
    initialValues: DEFAULT_LOCATION_FORM_DATA,
    load: loadExisting,
    save: (values) => updateLocation(id, toLocationInput(values)),
    onSaved: () => {
      showToast({ message: 'Location updated', variant: 'success' });
      navigate('/settings');
    }
  });

  return (
    <AddEditFormPage
      formId="location-form"
      status={form.status}
      recordName="Location"
      backLabel="Back to Settings"
      submitLabel="Save Changes"
      onCancel={() => navigate('/settings')}
    >
      <LocationForm
        id="location-form"
        formData={form.values}
        onChange={form.handleChange}
        onSubmit={form.handleSubmit}
        isLoading={form.status === 'saving'}
        error={form.error}
      />
    </AddEditFormPage>
  );
}
