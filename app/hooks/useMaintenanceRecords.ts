import { useCallback } from 'react';
import { useDatabase } from './useDatabase';
import type { MaintenanceRecord } from '../data/data-types';
import { success, failure } from '../../shared/resultUtils';
import type { Result } from '../../shared/result-types';
import { generateId } from '../utilities/dataUtils';

type CreateMaintenanceRecordInput = Omit<MaintenanceRecord, 'id' | 'createdAt'>;
type UpdateMaintenanceRecordInput = Partial<Omit<MaintenanceRecord, 'id' | 'createdAt'>>;

export function useMaintenanceRecords() {
  const { db } = useDatabase();

  const getMaintenanceRecordList = useCallback(
    async (vehicleId?: string): Promise<Result<MaintenanceRecord[]>> => {
      try {
        const results = vehicleId
          ? await db.maintenanceRecords
              .where('vehicleId')
              .equals(vehicleId)
              .reverse()
              .sortBy('servicedAt')
          : await db.maintenanceRecords.orderBy('servicedAt').reverse().toArray();

        const result = success(results);

        return result;
      } catch (err) {
        console.error('Failed to get maintenance record list:', err);
        const result = failure('Failed to load maintenance records');

        return result;
      }
    },
    [db]
  );

  const getMaintenanceRecord = useCallback(
    async (id: string): Promise<Result<MaintenanceRecord | undefined>> => {
      try {
        const record = await db.maintenanceRecords.get(id);
        const result = success(record);

        return result;
      } catch (err) {
        console.error('Failed to get maintenance record:', err);
        const result = failure('Failed to load maintenance record');

        return result;
      }
    },
    [db]
  );

  const createMaintenanceRecord = useCallback(
    async (input: CreateMaintenanceRecordInput): Promise<Result<MaintenanceRecord>> => {
      const record: MaintenanceRecord = {
        ...input,
        id: generateId(),
        createdAt: Date.now()
      };

      try {
        await db.maintenanceRecords.add(record);
        const result = success(record);

        return result;
      } catch (err) {
        console.error('Failed to create maintenance record:', err);
        const result = failure('Failed to create maintenance record');

        return result;
      }
    },
    [db]
  );

  const updateMaintenanceRecord = useCallback(
    async (id: string, input: UpdateMaintenanceRecordInput): Promise<Result<MaintenanceRecord>> => {
      try {
        const existing = await db.maintenanceRecords.get(id);

        if (!existing) {
          return failure('Maintenance record not found');
        }

        const updated: MaintenanceRecord = { ...existing, ...input };
        await db.maintenanceRecords.put(updated);
        const result = success(updated);

        return result;
      } catch (err) {
        console.error('Failed to update maintenance record:', err);
        const result = failure('Failed to update maintenance record');

        return result;
      }
    },
    [db]
  );

  const deleteMaintenanceRecord = useCallback(
    async (id: string): Promise<Result<void>> => {
      try {
        await db.maintenanceRecords.delete(id);
        const result = success();

        return result;
      } catch (err) {
        console.error('Failed to delete maintenance record:', err);
        const result = failure('Failed to delete maintenance record');

        return result;
      }
    },
    [db]
  );

  const maintenanceRecordsApi = {
    getMaintenanceRecordList,
    getMaintenanceRecord,
    createMaintenanceRecord,
    updateMaintenanceRecord,
    deleteMaintenanceRecord
  };

  return maintenanceRecordsApi;
}
