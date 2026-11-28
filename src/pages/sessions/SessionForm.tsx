import clsx from 'clsx';
import { FormInput } from '../../components/FormInput';
import { FormTextarea } from '../../components/FormTextarea';
import { FormSelect } from '../../components/FormSelect';
import { formatCost } from '../../utilities/formatUtils';
import type { VehicleRecord, LocationRecord } from '../../data/data-types';
import { getVehicleDisplayName } from '../../helpers/sessionHelpers';
import type { SessionFormData } from './session-types';

type SessionFormProps = {
  id?: string;
  formData: SessionFormData;
  onChange: (field: keyof SessionFormData, value: string) => void;
  onSubmit: (e: React.SubmitEvent<HTMLFormElement>) => void;
  isLoading: boolean;
  error: string;
  vehicles: VehicleRecord[];
  locations: LocationRecord[];
  calculatedCost: number;
  // Fields the assistant filled in, ringed until the user edits them
  highlightedFields?: ReadonlySet<keyof SessionFormData>;
};

const HIGHLIGHT_CLASS = 'ring-accent ring-2';

export function SessionForm(props: SessionFormProps) {
  const highlight = (field: keyof SessionFormData) => clsx(props.highlightedFields?.has(field) && HIGHLIGHT_CLASS);

  return (
    <form id={props.id} onSubmit={props.onSubmit} className="space-y-4">
      <FormSelect
        id="vehicle"
        className={highlight('vehicleId')}
        label="Vehicle"
        required
        value={props.formData.vehicleId}
        onChange={(e) => props.onChange('vehicleId', e.target.value)}
        disabled={props.isLoading}
        options={[
          { value: '', text: 'Select a vehicle' },
          ...props.vehicles.map((vehicle) => ({ value: vehicle.id, text: getVehicleDisplayName(vehicle) }))
        ]}
      />

      <FormSelect
        id="location"
        className={highlight('locationId')}
        label="Location"
        required
        value={props.formData.locationId}
        onChange={(e) => props.onChange('locationId', e.target.value)}
        disabled={props.isLoading}
        options={[
          { value: '', text: 'Select a location' },
          ...props.locations.map((location) => ({ value: location.id, text: location.name }))
        ]}
      />

      <FormInput
        id="energy"
        className={highlight('energyKwh')}
        label="Energy (kWh)"
        type="number"
        required
        step="0.01"
        min="0.01"
        value={props.formData.energyKwh}
        onChange={(e) => props.onChange('energyKwh', e.target.value)}
        placeholder="0.00"
        disabled={props.isLoading}
      />

      <FormInput
        id="rate"
        className={highlight('ratePerKwh')}
        label="Rate ($/kWh)"
        type="number"
        required
        step="0.001"
        min="0"
        value={props.formData.ratePerKwh}
        onChange={(e) => props.onChange('ratePerKwh', e.target.value)}
        placeholder="0.000"
        disabled={props.isLoading}
      />

      <FormInput
        id="charged-at"
        className={highlight('chargedAt')}
        label="Charged At"
        type="datetime-local"
        required
        value={props.formData.chargedAt}
        onChange={(e) => props.onChange('chargedAt', e.target.value)}
        disabled={props.isLoading}
      />

      <FormInput
        id="odometer"
        label="Odometer (mi)"
        type="number"
        step="1"
        min="0"
        value={props.formData.odometerStr}
        onChange={(e) => props.onChange('odometerStr', e.target.value)}
        placeholder="Optional — current odometer reading"
        disabled={props.isLoading}
      />

      <FormInput
        id="gas-price"
        label="Gas Price ($/gal)"
        type="number"
        step="0.01"
        min="0"
        value={props.formData.gasPriceStr}
        onChange={(e) => props.onChange('gasPriceStr', e.target.value)}
        placeholder="3.50"
        disabled={props.isLoading}
      />

      <FormTextarea
        id="notes"
        className={highlight('notes')}
        label="Notes (optional)"
        rows={3}
        value={props.formData.notes}
        onChange={(e) => props.onChange('notes', e.target.value)}
        placeholder="Add any notes about this charging session..."
        disabled={props.isLoading}
      />

      <div className="bg-background border-default rounded-lg border p-4">
        <div className="flex items-center justify-between">
          <span className="text-body-secondary text-sm font-medium">Estimated Cost:</span>
          <span className="text-primary text-lg font-semibold">{formatCost(props.calculatedCost)}</span>
        </div>
      </div>

      {props.error && (
        <div className="rounded-lg border border-red-500/20 bg-red-500/10 p-3">
          <p className="text-sm text-red-500">{props.error}</p>
        </div>
      )}
    </form>
  );
}
