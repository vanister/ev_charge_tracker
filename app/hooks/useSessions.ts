import { useCallback } from 'react';
import { useDatabase } from './useDatabase';
import type { ChargingSessionRecord } from '../data/data-types';
import type { CreateSessionInput } from '../pages/sessions/session-types';
import { success, failure } from '../../shared/resultUtils';
import type { Result } from '../../shared/result-types';
import { generateId } from '../utilities/dataUtils';

type UpdateSessionInput = Partial<Omit<ChargingSessionRecord, 'id'>>;

export function useSessions() {
  const { db } = useDatabase();

  const getSession = useCallback(
    async (id: string): Promise<Result<ChargingSessionRecord | undefined>> => {
      try {
        const session = await db.sessions.get(id);
        const result = success(session);

        return result;
      } catch (err) {
        console.error('Failed to get session:', err);
        const result = failure('Failed to load session');

        return result;
      }
    },
    [db]
  );

  const listSessions = useCallback(async (): Promise<Result<ChargingSessionRecord[]>> => {
    try {
      const sessions = await db.sessions.toArray();
      const result = success(sessions);

      return result;
    } catch (err) {
      console.error('Failed to load sessions:', err);
      const result = failure('Failed to load sessions');

      return result;
    }
  }, [db]);

  const createSession = useCallback(
    async (input: CreateSessionInput): Promise<Result<ChargingSessionRecord>> => {
      const costCents = Math.round(input.energyKwh * input.ratePerKwh * 100);

      const session: ChargingSessionRecord = {
        ...input,
        id: generateId(),
        costCents
      };

      try {
        await db.sessions.add(session);
        const result = success(session);

        return result;
      } catch (err) {
        console.error('Failed to create session:', err);
        const result = failure('Failed to create session');

        return result;
      }
    },
    [db]
  );

  const updateSession = useCallback(
    async (id: string, input: UpdateSessionInput): Promise<Result<ChargingSessionRecord>> => {
      try {
        const existing = await db.sessions.get(id);

        if (!existing) {
          return failure('Session not found');
        }

        const energyKwh = input.energyKwh ?? existing.energyKwh;
        const ratePerKwh = input.ratePerKwh ?? existing.ratePerKwh;
        const costCents =
          input.energyKwh !== undefined || input.ratePerKwh !== undefined
            ? Math.round(energyKwh * ratePerKwh * 100)
            : existing.costCents;

        const updated: ChargingSessionRecord = {
          ...existing,
          ...input,
          costCents
        };

        await db.sessions.put(updated);
        const result = success(updated);

        return result;
      } catch (err) {
        console.error('Failed to update session:', err);
        const result = failure('Failed to update session');

        return result;
      }
    },
    [db]
  );

  const deleteSession = useCallback(
    async (id: string): Promise<Result<void>> => {
      try {
        await db.sessions.delete(id);
        const result = success();

        return result;
      } catch (err) {
        console.error('Failed to delete session:', err);
        const result = failure('Failed to delete session');

        return result;
      }
    },
    [db]
  );

  const sessionsApi = {
    getSession,
    listSessions,
    createSession,
    updateSession,
    deleteSession
  };

  return sessionsApi;
}
