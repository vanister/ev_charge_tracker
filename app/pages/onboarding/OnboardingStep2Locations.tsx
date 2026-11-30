import { useLocations } from '../../hooks/useLocations';
import { useImmerState } from '../../hooks/useImmerState';
import { useVehiclesAndLocations } from '../../hooks/useVehiclesAndLocations';
import { Icon } from '../../components/Icon';
import { FormInput } from '../../components/FormInput';
import { OnboardingHeader } from './OnboardingHeader';
import { FormFooter } from '../../components/FormFooter';
import { OnboardingNavigationButtons } from './OnboardingNavigationButtons';

type OnboardingLocationFormData = {
  id: string;
  name: string;
  defaultRate: string;
};

type Step2State = {
  locationForms: OnboardingLocationFormData[];
  isLoading: boolean;
  error: string;
};

type OnboardingStep2LocationsProps = {
  onBack: () => void;
  onContinue: () => void;
};

export function OnboardingStep2Locations(props: OnboardingStep2LocationsProps) {
  const { updateLocation } = useLocations();
  const { activeLocations: locations } = useVehiclesAndLocations();
  // Built once, so the live list updating after a save never resets what the user typed
  const [state, setState] = useImmerState<Step2State>(() => ({
    locationForms: locations.map((loc) => ({
      id: loc.id,
      name: loc.name,
      defaultRate: `${loc.defaultRate}`
    })),
    isLoading: false,
    error: ''
  }));

  const handleLocationFormChange = (id: string, field: 'name' | 'defaultRate', value: string) => {
    setState((draft) => {
      const form = draft.locationForms.find((loc) => loc.id === id);
      if (form) {
        form[field] = value;
      }
      draft.error = '';
    });
  };

  const handleSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();

    setState((draft) => {
      draft.isLoading = true;
      draft.error = '';
    });

    try {
      for (const form of state.locationForms) {
        const location = locations.find((loc) => loc.id === form.id);
        if (!location) continue;

        const result = await updateLocation(location.id, {
          name: form.name.trim(),
          defaultRate: parseFloat(form.defaultRate)
        });

        if (!result.success) {
          setState((draft) => {
            draft.error = result.error || 'Failed to update location';
            draft.isLoading = false;
          });
          return;
        }
      }

      props.onContinue();
    } catch {
      setState((draft) => {
        draft.error = 'An unexpected error occurred';
      });
    } finally {
      setState((draft) => {
        draft.isLoading = false;
      });
    }
  };

  return (
    <div>
      <OnboardingHeader
        title="Review Charging Locations"
        description="We've added common charging locations. Customize the names and rates to match your needs."
      />

      <form onSubmit={handleSubmit}>
        <div className="mb-6 space-y-4">
          {state.locationForms.map((form, index) => {
            const location = locations.find((loc) => loc.id === form.id);
            if (!location) {
              return null;
            }

            return (
              <div key={form.id} className="bg-background border-default rounded-lg border p-4">
                <div className="flex items-start gap-4">
                  <div className="mt-2 shrink-0">
                    <Icon name={location.icon} size="lg" color={location.color} />
                  </div>

                  <div className="flex-1 space-y-3">
                    <FormInput
                      id={`location-name-${index}`}
                      label="Location Name"
                      type="text"
                      required
                      value={form.name}
                      onChange={(e) => handleLocationFormChange(form.id, 'name', e.target.value)}
                      placeholder="Location name"
                    />

                    <FormInput
                      id={`location-rate-${index}`}
                      label="Default Rate ($/kWh)"
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={form.defaultRate}
                      onChange={(e) =>
                        handleLocationFormChange(form.id, 'defaultRate', e.target.value)
                      }
                      placeholder="0.00"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {state.error && (
          <div className="mb-4 rounded-lg border border-red-500/20 bg-red-500/10 p-3">
            <p className="text-sm text-red-500">{state.error}</p>
          </div>
        )}

        <FormFooter>
          <OnboardingNavigationButtons
            onBack={props.onBack}
            continueLabel="Continue"
            disabled={state.isLoading}
          />
        </FormFooter>
      </form>
    </div>
  );
}
