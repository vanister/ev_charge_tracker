import { useVehiclesAndLocations } from '../../hooks/useVehiclesAndLocations';
import { EmptyState } from '../../components/EmptyState';
import { LocationItem } from './LocationItem';

export function LocationsSectionBody() {
  const { activeLocations: locations } = useVehiclesAndLocations();

  return locations.length === 0 ? (
    <EmptyState icon="map-pin" title="No locations yet" message="No locations have been added." />
  ) : (
    <div className="space-y-3">
      {locations.map((location) => (
        <LocationItem key={location.id} location={location} />
      ))}
    </div>
  );
}
