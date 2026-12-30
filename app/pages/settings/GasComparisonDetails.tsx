import { useNavigate } from 'react-router-dom';
import { useSettings } from '../../hooks/useSettings';
import { usePageConfig } from '../../hooks/usePageConfig';
import { useAddEditForm } from '../../hooks/useAddEditForm';
import { useToast } from '../../hooks/useToast';
import { AddEditFormPage } from '../../components/AddEditFormPage';
import { GasComparisonForm } from './GasComparisonForm';
import {
  DEFAULT_GAS_COMPARISON_FORM_DATA,
  toGasComparisonForm,
  toGasComparisonInput
} from './gasComparisonFormHelpers';

export function GasComparisonDetails() {
  usePageConfig('Gas Comparison', true);

  const navigate = useNavigate();
  const { getSettings, updateSettings } = useSettings();
  const { showToast } = useToast();

  // Falls back to the defaults, since the settings record can't be "not found"
  const loadSettings = async () => {
    const result = await getSettings();
    const values = toGasComparisonForm(result.success ? result.data : undefined);

    return values;
  };

  const form = useAddEditForm({
    initialValues: DEFAULT_GAS_COMPARISON_FORM_DATA,
    load: loadSettings,
    save: (values) => updateSettings(toGasComparisonInput(values)),
    onSaved: () => {
      showToast({ message: 'Gas comparison settings saved', variant: 'success' });
      navigate('/settings');
    }
  });

  return (
    <AddEditFormPage
      formId="gas-comparison-form"
      status={form.status}
      recordName="Settings"
      backLabel="Back to Settings"
      submitLabel="Save Changes"
      onCancel={() => navigate('/settings')}
    >
      <GasComparisonForm
        id="gas-comparison-form"
        formData={form.values}
        onChange={form.handleChange}
        onSubmit={form.handleSubmit}
        isLoading={form.status === 'saving'}
        error={form.error}
      />
    </AddEditFormPage>
  );
}
