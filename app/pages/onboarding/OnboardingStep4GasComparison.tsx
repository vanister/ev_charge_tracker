import { useSettings } from '../../hooks/useSettings';
import { useAddEditForm } from '../../hooks/useAddEditForm';
import { FormFooter } from '../../components/FormFooter';
import { OnboardingHeader } from './OnboardingHeader';
import { OnboardingNavigationButtons } from './OnboardingNavigationButtons';
import { GasComparisonForm } from '../settings/GasComparisonForm';
import {
  DEFAULT_GAS_COMPARISON_FORM_DATA,
  toGasComparisonForm,
  toGasComparisonInput
} from '../settings/gasComparisonFormHelpers';

type OnboardingStep4GasComparisonProps = {
  onBack: () => void;
  onContinue: () => Promise<void>;
};

export function OnboardingStep4GasComparison(props: OnboardingStep4GasComparisonProps) {
  const { getSettings, updateSettings } = useSettings();

  // Prefers already-saved values over defaults for returning users
  const loadSettings = async () => {
    const result = await getSettings();
    const values = toGasComparisonForm(result.success ? result.data : undefined);

    return values;
  };

  const form = useAddEditForm({
    initialValues: DEFAULT_GAS_COMPARISON_FORM_DATA,
    load: loadSettings,
    save: (values) => updateSettings(toGasComparisonInput(values)),
    onSaved: props.onContinue
  });

  const isSaving = form.status === 'saving';
  // The form is on screen while it loads, and submitting then would race the loaded values
  const isBusy = form.status !== 'ready';

  return (
    <div>
      <OnboardingHeader
        title="Set Gas Comparison"
        description="Compare your EV charging costs against a gas car. You can change these any time in Settings."
      />

      <GasComparisonForm
        id="onboarding-gas-comparison-form"
        formData={form.values}
        onChange={form.handleChange}
        onSubmit={form.handleSubmit}
        isLoading={isBusy}
        error={form.error}
      />

      <FormFooter>
        <OnboardingNavigationButtons
          onBack={props.onBack}
          continueLabel={isSaving ? 'Saving...' : 'Finish'}
          type="submit"
          form="onboarding-gas-comparison-form"
          disabled={isBusy}
        />
      </FormFooter>
    </div>
  );
}
