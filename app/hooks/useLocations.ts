import { useCallback } from 'react';
import { useDatabase } from './useDatabase';
import type { ActiveState, LocationRecord } from '../data/data-types';
import { success, failure } from '../../shared/resultUtils';
import type { Result } from '../../shared/result-types';
import { generateId } from '../utilities/dataUtils';
import type { NewLocation } from '../pages/settings/locationHelpers';

type UpdateLocation = Partial<Omit<LocationRecord, 'id' | 'createdAt'>>;

export function useLocations() {
  const { db } = useDatabase();

  const getLocation = useCallback(
    async (id: string): Promise<Result<LocationRecord | undefined>> => {
      try {
        const location = await db.locations.get(id);
        const result = success(location);

        return result;
      } catch (err) {
        console.error('Failed to get location:', err);
        const result = failure('Failed to load location');

        return result;
      }
    },
    [db]
  );

  const createLocation = useCallback(
    async (loc: NewLocation): Promise<Result<LocationRecord>> => {
      const location: LocationRecord = {
        ...loc,
        id: generateId(),
        createdAt: Date.now(),
        isActive: 1 as ActiveState
      };

      try {
        await db.locations.add(location);
        const result = success(location);

        return result;
      } catch (err) {
        console.error('Failed to create location:', err);
        const result = failure('Failed to create location');

        return result;
      }
    },
    [db]
  );

  const updateLocation = useCallback(
    async (id: string, loc: UpdateLocation): Promise<Result<LocationRecord>> => {
      try {
        const existing = await db.locations.get(id);

        if (!existing) {
          return failure('Location not found');
        }

        const updated: LocationRecord = { ...existing, ...loc };

        await db.locations.put(updated);
        const result = success(updated);

        return result;
      } catch (err) {
        console.error('Failed to update location:', err);
        const result = failure('Failed to update location');

        return result;
      }
    },
    [db]
  );

  const deleteLocation = useCallback(
    async (id: string): Promise<Result<void>> => {
      try {
        const sessionCount = await db.sessions.where('locationId').equals(id).count();

        if (sessionCount > 0) {
          return failure(`Cannot delete location with ${sessionCount} existing sessions`);
        }

        const result = await updateLocation(id, { isActive: 0 });

        if (!result.success) {
          return failure(result.error);
        }

        const outcome = success();

        return outcome;
      } catch (err) {
        console.error('Failed to delete location:', err);
        const outcome = failure('Failed to delete location');

        return outcome;
      }
    },
    [db, updateLocation]
  );

  const locationsApi = {
    getLocation,
    createLocation,
    updateLocation,
    deleteLocation
  };

  return locationsApi;
}
