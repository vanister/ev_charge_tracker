import { useContext } from 'react';
import { VehiclesAndLocationsContext } from '../contexts/VehiclesAndLocationsContext';

export function useVehiclesAndLocations() {
  const context = useContext(VehiclesAndLocationsContext);

  if (!context) {
    throw new Error('useVehiclesAndLocations must be used within VehiclesAndLocationsProvider');
  }

  return context;
}
