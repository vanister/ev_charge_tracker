import { useReferenceData } from '../../hooks/useReferenceData';
import { EmptyState } from '../../components/EmptyState';
import { LocationItem } from './LocationItem';

export function LocationsSectionBody() {
  const { activeLocations: locations } = useReferenceData();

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
