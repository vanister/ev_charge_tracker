import type { CreateVehicleInput, VehicleRecord } from '../../../data/data-types';

export const DEFAULT_VEHICLE_FORM_DATA = {
  year: '',
  make: '',
  model: '',
  name: '',
  trim: '',
  batteryCapacity: '',
  range: '',
  notes: ''
};

export type VehicleFormData = typeof DEFAULT_VEHICLE_FORM_DATA;

export function toVehicleForm(vehicle: VehicleRecord): VehicleFormData {
  const form = {
    year: `${vehicle.year}`,
    make: vehicle.make,
    model: vehicle.model,
    name: vehicle.name ?? '',
    trim: vehicle.trim ?? '',
    batteryCapacity: `${vehicle.batteryCapacity ?? ''}`,
    range: `${vehicle.range ?? ''}`,
    notes: vehicle.notes ?? ''
  };

  return form;
}

export function toVehicleInput(form: VehicleFormData): CreateVehicleInput {
  const input = {
    year: parseInt(form.year, 10),
    make: form.make.trim(),
    model: form.model.trim(),
    name: form.name.trim() || undefined,
    trim: form.trim.trim() || undefined,
    batteryCapacity: toPositiveInteger(form.batteryCapacity),
    range: toPositiveInteger(form.range),
    notes: form.notes.trim() || undefined,
    icon: '🚗'
  };

  return input;
}

function toPositiveInteger(value: string): number | undefined {
  const parsed = parseInt(value, 10);
  const positive = parsed > 0 ? parsed : undefined;

  return positive;
}
