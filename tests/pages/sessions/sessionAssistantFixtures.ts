import type {
  ChargingSessionRecord,
  LocationRecord,
  VehicleRecord
} from '../../../src/data/data-types';

export const TZ = 'America/Chicago';
export const NOW = new Date(2026, 10, 28, 9, 30).getTime();

export const VEHICLE_A: VehicleRecord = {
  id: 'veh-a',
  name: 'Mach-E',
  make: 'Ford',
  model: 'Mustang Mach-E',
  year: 2024,
  icon: 'car',
  createdAt: 1,
  isActive: 1
};

export const VEHICLE_B: VehicleRecord = { ...VEHICLE_A, id: 'veh-b', name: 'Mach 3', createdAt: 2 };

export const HOME: LocationRecord = {
  id: 'loc-home',
  name: 'Home',
  icon: 'home',
  color: '#3b82f6',
  defaultRate: 0.125,
  createdAt: 1,
  isActive: 1
};

export const WORK: LocationRecord = {
  ...HOME,
  id: 'loc-work',
  name: 'Work',
  defaultRate: 0.2,
  icon: 'building'
};

export const SESSION: ChargingSessionRecord = {
  id: 'ses-1',
  vehicleId: 'veh-a',
  locationId: 'loc-home',
  energyKwh: 30,
  ratePerKwh: 0.125,
  costCents: 375,
  chargedAt: new Date(2026, 10, 27, 20, 0).getTime(),
  notes: 'overnight'
};
