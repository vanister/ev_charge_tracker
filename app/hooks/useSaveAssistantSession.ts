import { useCallback } from 'react';
import type { Result } from '../../shared/result-types';
import { failure, success } from '../../shared/resultUtils';
import { readPreferences, writePreferences } from '../helpers/preferenceHelpers';
import type { SessionProposal } from '../types/assistant-types';
import { useSessions } from './useSessions';
import { useToast } from './useToast';

// Saves an approved card the same way the session form does: write, then remember the vehicle and location
export function useSaveAssistantSession() {
  const { createSession, updateSession } = useSessions();
  const { showToast } = useToast();

  const saveSession = useCallback(
    async (card: SessionProposal): Promise<Result<void>> => {
      const { sessionId, session } = card;
      const result = sessionId
        ? await updateSession(sessionId, session)
        : await createSession(session);

      if (!result.success) {
        showToast({ message: `Failed to save session: ${result.error}`, variant: 'error' });
        return failure(result.error);
      }

      // Merged into a fresh read, since this hook lives in the long-lived provider and a held copy would undo
      // preference changes made on other pages since the app loaded
      writePreferences({
        ...readPreferences(),
        lastVehicleId: session.vehicleId,
        lastLocationId: session.locationId
      });
      showToast({ message: sessionId ? 'Session updated' : 'Session added', variant: 'success' });

      const outcome = success();

      return outcome;
    },
    [createSession, updateSession, showToast]
  );

  return saveSession;
}
