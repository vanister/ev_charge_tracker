import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useVehiclesAndLocations } from '../../../hooks/useVehiclesAndLocations';
import { useVehicles } from '../../../hooks/useVehicles';
import { ItemListButton } from '../../../components/ItemListButton';
import { VehicleItem } from './VehicleItem';

export function VehiclesSectionBody() {
  const navigate = useNavigate();
  const { deleteVehicle } = useVehicles();
  const { activeVehicles } = useVehiclesAndLocations();
  const sortedVehicles = useMemo(
    () => [...activeVehicles].sort((a, b) => b.createdAt - a.createdAt),
    [activeVehicles]
  );

  const handleAdd = () => {
    navigate('/settings/vehicles/add');
  };

  const handleDelete = async (id: string) => {
    const confirmed = confirm('Are you sure you want to delete this vehicle?');

    if (!confirmed) {
      return;
    }

    const result = await deleteVehicle(id);

    if (!result.success) {
      alert(`Failed to delete vehicle: ${result.error}`);
    }
  };

  return (
    <div className="vehicles-section-body space-y-3">
      <ItemListButton label="Add vehicle" onClick={handleAdd} />
      {sortedVehicles.length === 0 && (
        <p className="text-body-secondary text-center text-sm">
          Add your first electric vehicle to start tracking charging sessions.
        </p>
      )}
      {sortedVehicles.map((vehicle) => (
        <VehicleItem key={vehicle.id} vehicle={vehicle} onDelete={handleDelete} />
      ))}
    </div>
  );
}
