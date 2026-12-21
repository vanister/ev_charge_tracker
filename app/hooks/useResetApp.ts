import { useCallback } from 'react';
import { useDatabase } from './useDatabase';
import { success, failure } from '../../shared/resultUtils';
import type { Result } from '../../shared/result-types';

export function useResetApp() {
  const { db } = useDatabase();

  const resetApp = useCallback(async (): Promise<Result<void>> => {
    try {
      const tables = [
        db.vehicles,
        db.sessions,
        db.locations,
        db.settings,
        db.systemConfig,
        db.maintenanceRecords
      ];

      await db.transaction('rw', tables, async () => {
        await Promise.all(tables.map((t) => t.clear()));
      });

      const result = success();

      return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to reset app data.';
      const result = failure(msg);

      return result;
    }
  }, [db]);

  const resetAppApi = { resetApp };

  return resetAppApi;
}
