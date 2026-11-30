import { createContext } from 'react';
import type { LocationRecord, VehicleRecord } from '../data/data-types';

export type VehiclesAndLocationsContextValue = {
  vehicles: VehicleRecord[];
  activeVehicles: VehicleRecord[];
  locations: LocationRecord[];
  activeLocations: LocationRecord[];
};

export const VehiclesAndLocationsContext = createContext<VehiclesAndLocationsContextValue | null>(
  null
);
