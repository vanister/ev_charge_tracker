import type { MaintenanceRecord } from '../../data/data-types';
import type { DEFAULT_MAINTENANCE_FORM_DATA } from './maintenanceFormHelpers';

export type MaintenanceGroup = {
  label: string;
  records: MaintenanceRecord[];
};

export type MaintenanceFormData = typeof DEFAULT_MAINTENANCE_FORM_DATA;
