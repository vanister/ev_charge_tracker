import { useCallback, useMemo } from 'react';
import type { Turn } from '../../../shared/assistant-types';
import { DEFAULT_GAS_PRICE_CENTS } from '../../constants';
import type { ChargingSessionRecord } from '../../data/data-types';
import { buildAssistantRequest, toAssistantReply } from '../../helpers/assistantHelpers';
import { readPreferences } from '../../helpers/preferenceHelpers';
import { buildSessionContext, resolveProposal } from '../../helpers/sessionAssistantHelpers';
import { resolveLookup } from '../../helpers/sessionLookupHelpers';
import type {
  AssistantData,
  AssistantReply,
  ClientAssistantArea
} from '../../types/assistant-types';
import { postAssistantMessage } from '../../clients/assistantClient';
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

    const assistantData: AssistantData = {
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

    return assistantData;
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

      const reply = toAssistantReply(
        result,
        (proposal) => resolveProposal(proposal, data, Date.now()),
        (findSessions) => resolveLookup(findSessions, data)
      );

      return reply;
    },
    [loadData]
  );

  const sessionsAssistantArea: ClientAssistantArea = useMemo(
    () => ({ area: 'sessions', requestReply }),
    [requestReply]
  );

  return sessionsAssistantArea;
}
