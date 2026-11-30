import { createContext } from 'react';
import type { LocationRecord, VehicleRecord } from '../data/data-types';

export type ReferenceDataContextValue = {
  vehicles: VehicleRecord[];
  activeVehicles: VehicleRecord[];
  locations: LocationRecord[];
  activeLocations: LocationRecord[];
};

export const ReferenceDataContext = createContext<ReferenceDataContextValue | null>(null);
