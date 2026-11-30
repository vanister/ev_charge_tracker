import { useCallback } from 'react';
import type { Result } from '../../shared/result-types';
import { failure, success } from '../../shared/resultUtils';
import type { ApprovalCard } from '../types/assistant-types';
import { useSessions } from './useSessions';
import { useToast } from './useToast';
import { useUserPreferences } from './useUserPreferences';

// Saves an approved card the same way the session form does: write, then remember the vehicle and location
export function useSaveAssistantSession() {
  const { createSession, updateSession } = useSessions();
  const { updatePreferences } = useUserPreferences();
  const { showToast } = useToast();

  return useCallback(
    async (card: ApprovalCard): Promise<Result<void>> => {
      const { sessionId, session } = card;
      const result = sessionId
        ? await updateSession(sessionId, session)
        : await createSession(session);

      if (!result.success) {
        showToast({ message: `Failed to save session: ${result.error}`, variant: 'error' });
        return failure(result.error);
      }

      updatePreferences({ lastVehicleId: session.vehicleId, lastLocationId: session.locationId });
      showToast({ message: sessionId ? 'Session updated' : 'Session added', variant: 'success' });

      return success();
    },
    [createSession, updateSession, updatePreferences, showToast]
  );
}
