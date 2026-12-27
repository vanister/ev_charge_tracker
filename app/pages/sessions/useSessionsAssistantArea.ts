import { useCallback, useMemo } from 'react';
import type { FindSessions } from '../../../shared/assistant-tools';
import type { Lookup, Turn } from '../../../shared/assistant-types';
import { DEFAULT_GAS_PRICE_CENTS } from '../../constants';
import type { ChargingSessionRecord } from '../../data/data-types';
import {
  buildAssistantRequest,
  createFailedReply,
  toAssistantReply
} from '../../helpers/assistantHelpers';
import { readPreferences } from '../../helpers/preferenceHelpers';
import { buildSessionContext, resolveProposal } from '../../helpers/sessionAssistantHelpers';
import { findSessions, resolveLookup } from '../../helpers/sessionLookupHelpers';
import type {
  AssistantData,
  AssistantReply,
  ClientAssistantArea
} from '../../types/assistant-types';
import { postAssistantMessage } from '../../clients/assistantClient';
import { useSessions } from '../../hooks/useSessions';
import { useSettings } from '../../hooks/useSettings';
import { useVehiclesAndLocations } from '../../hooks/useVehiclesAndLocations';

// The sessions in view are the only ones the assistant may change
export function useSessionsAssistantArea(
  sessionsInView: ChargingSessionRecord[]
): ClientAssistantArea {
  const { activeVehicles, activeLocations } = useVehiclesAndLocations();
  const { getSettings } = useSettings();
  const { listSessions } = useSessions();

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
      const reply = await postRequest(message, history, data);

      return reply;
    },
    [loadData]
  );

  const answerLookup = useCallback(
    async (message: string, history: Turn[], args: FindSessions): Promise<AssistantReply> => {
      const data = await loadData();
      const sessions = await listSessions();

      if (!sessions.success) {
        return createFailedReply();
      }

      const lookup = findSessions(args, data, sessions.data);
      const reply = await postRequest(message, history, data, lookup);
      const lookupReply: AssistantReply = { ...reply, matched: lookup.matched };

      return lookupReply;
    },
    [loadData, listSessions]
  );

  const sessionsAssistantArea: ClientAssistantArea = useMemo(
    () => ({ area: 'sessions', requestReply, answerLookup }),
    [requestReply, answerLookup]
  );

  return sessionsAssistantArea;
}

async function postRequest(
  message: string,
  history: Turn[],
  data: AssistantData,
  lookup?: Lookup
): Promise<AssistantReply> {
  const context = buildSessionContext(
    data,
    Date.now(),
    Intl.DateTimeFormat().resolvedOptions().timeZone
  );
  const request = buildAssistantRequest(message, history, context, lookup);
  const result = await postAssistantMessage(request);

  const reply = toAssistantReply(
    result,
    (proposal) => resolveProposal(proposal, data, Date.now()),
    (findSessions) => resolveLookup(findSessions, data)
  );

  return reply;
}
