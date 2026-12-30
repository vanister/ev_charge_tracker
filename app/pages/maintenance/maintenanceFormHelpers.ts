import { getDateGroupKey, dateInputToTimestamp } from '../../utilities/dateUtils';
import type { MaintenanceRecord, VehicleRecord } from '../../data/data-types';
import type { MaintenanceFormData } from './maintenance-types';
import { getActiveVehicles } from './maintenanceHelpers';
import type { MaintenanceType } from '../../constants';

export const DEFAULT_MAINTENANCE_FORM_DATA = {
  vehicleId: '',
  type: '',
  description: '',
  servicedAt: '',
  cost: '',
  mileage: '',
  serviceProvider: '',
  nextDueDate: '',
  nextDueMileage: '',
  notes: ''
};

export function toMaintenanceForm(record: MaintenanceRecord): MaintenanceFormData {
  const form = {
    vehicleId: record.vehicleId,
    type: record.type,
    description: record.description ?? '',
    servicedAt: getDateGroupKey(record.servicedAt),
    cost: record.costCents ? (record.costCents / 100).toFixed(2) : '',
    mileage: record.mileage ? `${record.mileage}` : '',
    serviceProvider: record.serviceProvider ?? '',
    nextDueDate: record.nextDueDate ? getDateGroupKey(record.nextDueDate) : '',
    nextDueMileage: record.nextDueMileage ? `${record.nextDueMileage}` : '',
    notes: record.notes ?? ''
  };

  return form;
}

export function buildRecord(
  formData: MaintenanceFormData
): Omit<MaintenanceRecord, 'id' | 'createdAt'> {
  const record: Omit<MaintenanceRecord, 'id' | 'createdAt'> = {
    vehicleId: formData.vehicleId,
    // The select only offers known types
    type: formData.type as MaintenanceType,
    description: formData.description || undefined,
    servicedAt: dateInputToTimestamp(formData.servicedAt),
    costCents: formData.cost ? Math.round(+formData.cost * 100) : undefined,
    mileage: formData.mileage ? +formData.mileage : undefined,
    serviceProvider: formData.serviceProvider || undefined,
    nextDueDate: formData.nextDueDate ? dateInputToTimestamp(formData.nextDueDate) : undefined,
    nextDueMileage: formData.nextDueMileage ? +formData.nextDueMileage : undefined,
    notes: formData.notes || undefined
  };

  return record;
}

export function getDefaultDate(): string {
  const defaultDate = getDateGroupKey(Date.now());

  return defaultDate;
}

// Keeps a soft-deleted vehicle selectable when editing a record that still references it
export function getSelectableVehicles(
  vehicles: VehicleRecord[],
  currentVehicleId: string
): VehicleRecord[] {
  const selectableVehicles = vehicles.filter((v) => v.isActive === 1 || v.id === currentVehicleId);

  return selectableVehicles;
}

export function getDefaultVehicleId(
  vehicles: VehicleRecord[],
  requestedVehicleId?: string | null
): string {
  const activeVehicles = getActiveVehicles(vehicles);

  if (requestedVehicleId && activeVehicles.some((v) => v.id === requestedVehicleId)) {
    return requestedVehicleId;
  }

  return activeVehicles.length === 1 ? activeVehicles[0].id : '';
}
