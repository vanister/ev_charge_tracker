import { useCallback, useMemo } from 'react';
import type { Turn } from '../../../shared/assistant-types';
import { ASSISTANT_DEFAULT_ERROR_NOTICE, DEFAULT_GAS_PRICE_CENTS } from '../../constants';
import type { ChargingSessionRecord } from '../../data/data-types';
import {
  buildAssistantRequest,
  createMessage,
  toAssistantReply
} from '../../helpers/assistantHelpers';
import { readPreferences } from '../../helpers/preferenceHelpers';
import { buildSessionContext, resolveProposal } from '../../helpers/sessionAssistantHelpers';
import type {
  AssistantData,
  AssistantReply,
  ClientAssistantArea
} from '../../types/assistant-types';
import { postAssistantMessage } from '../../utilities/assistantClient';
import { useSettings } from '../../hooks/useSettings';
import { useVehiclesAndLocations } from '../../hooks/useVehiclesAndLocations';

// The sessions in view are the only ones the assistant may change
export function useSessionsAssistantArea(
  sessionsInView: ChargingSessionRecord[]
): ClientAssistantArea {
  const { activeVehicles, activeLocations } = useVehiclesAndLocations();
  const { getSettings } = useSettings();

  // Preferences and settings are read on each send, since they can change while the page stays open
  const loadData = useCallback(async (): Promise<AssistantData> => {
    const settings = await getSettings();

    return {
      vehicles: activeVehicles,
      locations: activeLocations,
      sessions: sessionsInView,
      preferences: readPreferences(),
      // == null because a gas price of 0 is a real value
      defaultGasPriceCents:
        settings.success && settings.data?.gasPriceCents != null
          ? settings.data.gasPriceCents
          : DEFAULT_GAS_PRICE_CENTS,
      dateTimePrefs: settings.success
        ? { dateFormat: settings.data?.dateFormat, timeFormat: settings.data?.timeFormat }
        : undefined
    };
  }, [activeVehicles, activeLocations, sessionsInView, getSettings]);

  const requestReply = useCallback(
    async (message: string, history: Turn[]): Promise<AssistantReply> => {
      const data = await loadData();
      const context = buildSessionContext(
        data,
        Date.now(),
        Intl.DateTimeFormat().resolvedOptions().timeZone
      );
      const result = await postAssistantMessage(buildAssistantRequest(message, history, context));

      // The Worker only sends a sessions tool to the sessions area, so any other tool is a bad
      // response
      return toAssistantReply(result, (call) =>
        call.tool === 'proposeSession'
          ? resolveProposal(call.args, data, Date.now())
          : createMessage('notice', ASSISTANT_DEFAULT_ERROR_NOTICE)
      );
    },
    [loadData]
  );

  return useMemo(() => ({ area: 'sessions', requestReply }), [requestReply]);
}
