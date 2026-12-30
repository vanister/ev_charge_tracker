import { useParams, useNavigate } from 'react-router-dom';
import { useSessions } from '../../hooks/useSessions';
import { useSettings } from '../../hooks/useSettings';
import { useUserPreferences } from '../../hooks/useUserPreferences';
import { usePageConfig } from '../../hooks/usePageConfig';
import { useAddEditForm } from '../../hooks/useAddEditForm';
import { useVehiclesAndLocations } from '../../hooks/useVehiclesAndLocations';
import { useToast } from '../../hooks/useToast';
import { AddEditFormPage } from '../../components/AddEditFormPage';
import { DEFAULT_GAS_PRICE_CENTS } from '../../constants';
import { SessionForm } from './SessionForm';
import type { SessionFormData } from './session-types';
import { SessionFormEmptyStates } from './SessionFormEmptyStates';
import {
  calculateCostCents,
  DEFAULT_SESSION_FORM_DATA,
  getDefaultDateTime,
  getLocationChange,
  toSessionForm,
  toSessionInput
} from './sessionFormHelpers';

export function SessionDetails() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { getSession, createSession, updateSession } = useSessions();
  const { getSettings } = useSettings();
  const { showToast } = useToast();
  const { activeVehicles: vehicles, locations } = useVehiclesAndLocations();
  const { preferences, updatePreferences } = useUserPreferences();

  usePageConfig(id ? 'Edit Session' : 'Add Session', true);

  const loadExisting = async (sessionId: string) => {
    const result = await getSession(sessionId);
    const values = result.success && result.data ? toSessionForm(result.data) : undefined;

    return values;
  };

  // A new session starts on the last used vehicle and location, unless that vehicle was deleted since
  const loadNew = async () => {
    const settings = await getSettings();
    const gasPriceCents =
      (settings.success ? settings.data?.gasPriceCents : undefined) ?? DEFAULT_GAS_PRICE_CENTS;
    const values = {
      ...DEFAULT_SESSION_FORM_DATA,
      vehicleId: vehicles.find((v) => v.id === preferences.lastVehicleId)?.id ?? '',
      ...getLocationChange(
        locations.find((l) => l.id === preferences.lastLocationId)?.id ?? '',
        locations
      ),
      gasPriceStr: (gasPriceCents / 100).toFixed(2),
      chargedAt: getDefaultDateTime()
    };

    return values;
  };

  const form = useAddEditForm({
    initialValues: DEFAULT_SESSION_FORM_DATA,
    load: () => (id ? loadExisting(id) : loadNew()),
    save: (values) =>
      id ? updateSession(id, toSessionInput(values)) : createSession(toSessionInput(values)),
    onSaved: (values) => {
      updatePreferences({ lastVehicleId: values.vehicleId, lastLocationId: values.locationId });
      showToast({ message: id ? 'Session updated' : 'Session added', variant: 'success' });
      navigate('/sessions');
    }
  });

  const handleChange = (field: keyof SessionFormData, value: string) => {
    if (field === 'locationId') {
      form.setValues(getLocationChange(value, locations));
      return;
    }

    form.handleChange(field, value);
  };

  const hasVehicles = vehicles.length > 0;
  const hasLocations = locations.length > 0;

  if (form.status !== 'notFound' && (!hasVehicles || !hasLocations)) {
    return (
      <SessionFormEmptyStates
        hasVehicles={hasVehicles}
        hasLocations={hasLocations}
        onNavigate={navigate}
      />
    );
  }

  const calculatedCost = calculateCostCents(
    +form.values.energyKwh || 0,
    +form.values.ratePerKwh || 0
  );

  return (
    <AddEditFormPage
      formId="session-form"
      status={form.status}
      recordName="Session"
      backLabel="Back to Sessions"
      submitLabel={id ? 'Update Session' : 'Add Session'}
      onCancel={() => navigate('/sessions')}
    >
      <SessionForm
        id="session-form"
        formData={form.values}
        onChange={handleChange}
        onSubmit={form.handleSubmit}
        isLoading={form.status === 'saving'}
        error={form.error}
        vehicles={vehicles}
        locations={locations}
        calculatedCost={calculatedCost}
      />
    </AddEditFormPage>
  );
}
