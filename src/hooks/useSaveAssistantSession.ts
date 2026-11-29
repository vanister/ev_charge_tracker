import { useCallback } from 'react';
import type { Result } from '../../shared/result-types';
import { failure, success } from '../../shared/resultUtils';
import { ChargingSessionRecordSchema } from '../data/schemas';
import { toSessionInput } from '../helpers/sessionAssistantHelpers';
import type { ApprovalCard } from '../types/assistant-types';
import { useSessions } from './useSessions';
import { useToast } from './useToast';
import { useUserPreferences } from './useUserPreferences';

const SESSION_INPUT_SCHEMA = ChargingSessionRecordSchema.omit({ id: true, costCents: true });

// Saves an approved card the same way the session form does: validate, write, remember the vehicle and location
export function useSaveAssistantSession() {
  const { createSession, updateSession } = useSessions();
  const { updatePreferences } = useUserPreferences();
  const { showToast } = useToast();

  return useCallback(
    async (card: ApprovalCard): Promise<Result<void>> => {
      const input = SESSION_INPUT_SCHEMA.safeParse(toSessionInput(card.session));

      if (!input.success) {
        showToast({ message: 'Those session details are not valid', variant: 'error' });
        return failure('Invalid session details');
      }

      const updateId = card.action === 'update' ? card.session.sessionId : undefined;
      const result = updateId
        ? await updateSession(updateId, input.data)
        : await createSession(input.data);

      if (!result.success) {
        showToast({ message: `Failed to save session: ${result.error}`, variant: 'error' });
        return failure(result.error);
      }

      updatePreferences({
        lastVehicleId: card.session.vehicleId,
        lastLocationId: card.session.locationId
      });
      showToast({ message: updateId ? 'Session updated' : 'Session added', variant: 'success' });

      return success();
    },
    [createSession, updateSession, updatePreferences, showToast]
  );
}
