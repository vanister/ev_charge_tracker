import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { FullscreenLoader } from '../components/FullscreenLoader';
import { VehiclesAndLocationsContext } from '../contexts/VehiclesAndLocationsContext';
import type { ActiveState, VehiclesAndLocations } from '../data/data-types';
import { observeVehiclesAndLocations } from '../data/repositories';
import { useDatabase } from '../hooks/useDatabase';
import { useToast } from '../hooks/useToast';

type VehiclesAndLocationsProviderProps = {
  children: ReactNode;
};

// Loads vehicles and locations once and keeps them live, so a save on any page shows up everywhere
export function VehiclesAndLocationsProvider(props: VehiclesAndLocationsProviderProps) {
  const { db } = useDatabase();
  const { showToast } = useToast();
  // Undefined until the first read, so no page mistakes "still loading" for "none yet"
  const [data, setData] = useState<VehiclesAndLocations>();

  useEffect(() => {
    const subscription = observeVehiclesAndLocations(db).subscribe({
      next: setData,
      error: (err) => {
        console.error('Failed to load vehicles and locations:', err);
        // Dexie ends the subscription on error, so without the toast every page would quietly look empty
        showToast({
          message: 'Failed to load vehicles and locations',
          variant: 'error',
          persistent: true
        });
        setData({ vehicles: [], locations: [] });
      }
    });

    return () => subscription.unsubscribe();
  }, [db, showToast]);

  const value = useMemo(
    () =>
      data && {
        vehicles: data.vehicles,
        activeVehicles: data.vehicles.filter(isActive),
        locations: data.locations,
        activeLocations: data.locations.filter(isActive)
      },
    [data]
  );

  if (!value) {
    return <FullscreenLoader />;
  }

  return (
    <VehiclesAndLocationsContext.Provider value={value}>
      {props.children}
    </VehiclesAndLocationsContext.Provider>
  );
}

function isActive(record: { isActive: ActiveState }) {
  return record.isActive === 1;
}
