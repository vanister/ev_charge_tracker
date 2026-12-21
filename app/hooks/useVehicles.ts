import { useCallback } from 'react';
import { useDatabase } from './useDatabase';
import type { VehicleRecord } from '../data/data-types';
import { generateId } from '../utilities/dataUtils';
import { success, failure } from '../../shared/resultUtils';
import type { Result } from '../../shared/result-types';
import type {
  CreateVehicleInput,
  UpdateVehicleInput
} from '../pages/settings/vehicles/vehicle-types';

export function useVehicles() {
  const { db } = useDatabase();

  const getVehicle = useCallback(
    async (id: string): Promise<Result<VehicleRecord | undefined>> => {
      try {
        const vehicle = await db.vehicles.get(id);
        const result = success(vehicle);

        return result;
      } catch (err) {
        console.error('Failed to get vehicle:', err);
        const result = failure('Failed to load vehicle');

        return result;
      }
    },
    [db]
  );

  const createVehicle = useCallback(
    async (input: CreateVehicleInput): Promise<Result<VehicleRecord>> => {
      const vehicle: VehicleRecord = {
        ...input,
        icon: '🚗',
        id: generateId(),
        createdAt: Date.now(),
        isActive: 1
      };

      try {
        await db.vehicles.add(vehicle);
        const result = success(vehicle);

        return result;
      } catch (err) {
        console.error('Failed to create vehicle:', err);
        const result = failure('Failed to create vehicle');

        return result;
      }
    },
    [db]
  );

  const updateVehicle = useCallback(
    async (id: string, input: UpdateVehicleInput): Promise<Result<VehicleRecord>> => {
      try {
        const existing = await db.vehicles.get(id);

        if (!existing) {
          return failure('Vehicle not found');
        }

        const updated: VehicleRecord = { ...existing, ...input, icon: '🚗' };

        await db.vehicles.put(updated);
        const result = success(updated);

        return result;
      } catch (err) {
        console.error('Failed to update vehicle:', err);
        const result = failure('Failed to update vehicle');

        return result;
      }
    },
    [db]
  );

  const deleteVehicle = useCallback(
    async (id: string): Promise<Result<void>> => {
      try {
        const sessionCount = await db.sessions.where('vehicleId').equals(id).count();

        if (sessionCount > 0) {
          return failure(`Cannot delete vehicle with ${sessionCount} existing sessions`);
        }

        const result = await updateVehicle(id, { isActive: 0 });

        if (!result.success) {
          return failure(result.error);
        }

        const outcome = success();

        return outcome;
      } catch (err) {
        console.error('Failed to delete vehicle:', err);
        const outcome = failure('Failed to delete vehicle');

        return outcome;
      }
    },
    [db, updateVehicle]
  );

  const vehiclesApi = {
    getVehicle,
    createVehicle,
    updateVehicle,
    deleteVehicle
  };

  return vehiclesApi;
}
