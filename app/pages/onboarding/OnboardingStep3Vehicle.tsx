import { useState } from 'react';
import { useVehicles } from '../../hooks/useVehicles';
import { useAddEditForm } from '../../hooks/useAddEditForm';
import { useVehiclesAndLocations } from '../../hooks/useVehiclesAndLocations';
import { OnboardingHeader } from './OnboardingHeader';
import { FormFooter } from '../../components/FormFooter';
import { OnboardingNavigationButtons } from './OnboardingNavigationButtons';
import { VehicleForm } from '../settings/vehicles/VehicleForm';
import { DEFAULT_VEHICLE_FORM_DATA, toVehicleInput } from '../settings/vehicles/vehicleHelpers';

type OnboardingStep3VehicleProps = {
  onBack: () => void;
  onContinue: () => Promise<void>;
};

export function OnboardingStep3Vehicle(props: OnboardingStep3VehicleProps) {
  const { createVehicle } = useVehicles();
  const { activeVehicles } = useVehiclesAndLocations();
  // Taken once, so saving a vehicle here doesn't swap the form for the "ready" view before moving on
  const [vehicles] = useState(activeVehicles);
  const form = useAddEditForm({
    initialValues: DEFAULT_VEHICLE_FORM_DATA,
    save: (values) => createVehicle(toVehicleInput(values)),
    onSaved: props.onContinue
  });

  const hasVehicles = vehicles && vehicles.length > 0;
  const isSaving = form.status === 'saving';

  // todo - DRY this up
  if (hasVehicles) {
    return (
      <div>
        <OnboardingHeader
          title="Vehicles Ready"
          description={`You already have ${vehicles.length} vehicle${vehicles.length > 1 ? 's' : ''} in your garage.`}
        />

        <div className="mb-6 space-y-3">
          {vehicles.map((vehicle) => (
            <div
              key={vehicle.id}
              className="bg-surface border-default flex items-center gap-3 rounded-lg border p-4"
            >
              <div className="flex-1">
                <div className="text-body font-medium">
                  {vehicle.name || `${vehicle.year} ${vehicle.make} ${vehicle.model}`}
                </div>
                {vehicle.name && (
                  <div className="text-body-secondary text-sm">
                    {vehicle.year} {vehicle.make} {vehicle.model}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        <FormFooter>
          <OnboardingNavigationButtons
            onBack={props.onBack}
            continueLabel="Continue"
            type="button"
            onContinue={props.onContinue}
          />
        </FormFooter>
      </div>
    );
  }

  return (
    <div>
      <OnboardingHeader
        title="Add Your Vehicle"
        description="Let's add your first electric vehicle to start tracking charges."
      />

      <VehicleForm
        id="onboarding-vehicle-form"
        formData={form.values}
        onChange={form.handleChange}
        onSubmit={form.handleSubmit}
        isLoading={isSaving}
        error={form.error}
      />

      <FormFooter>
        <OnboardingNavigationButtons
          onBack={props.onBack}
          continueLabel={isSaving ? 'Saving...' : 'Create Vehicle'}
          type="submit"
          form="onboarding-vehicle-form"
          disabled={isSaving}
        />
      </FormFooter>
    </div>
  );
}
