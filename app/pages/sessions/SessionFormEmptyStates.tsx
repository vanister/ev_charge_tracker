import { EmptyState } from '../../components/EmptyState';

type SessionFormEmptyStatesProps = {
  hasVehicles: boolean;
  hasLocations: boolean;
  onNavigate: (path: string) => void;
};

export function SessionFormEmptyStates({
  hasVehicles,
  hasLocations,
  onNavigate
}: SessionFormEmptyStatesProps) {
  if (!hasVehicles) {
    return (
      <EmptyState
        icon="car"
        title="No Vehicles Found"
        message="You need to add a vehicle before creating a charging session."
        actionLabel="Add Your First Vehicle"
        onAction={() => onNavigate('/settings/vehicles/add')}
      />
    );
  }

  if (!hasLocations) {
    return (
      <EmptyState
        icon="map-pin"
        title="No Locations Found"
        message="You need to add a location before creating a charging session."
        actionLabel="Manage Locations"
        onAction={() => onNavigate('/settings')}
      />
    );
  }

  return null;
}
