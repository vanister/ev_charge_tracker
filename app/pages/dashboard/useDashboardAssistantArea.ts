import { useCallback, useMemo } from 'react';
import type { Turn } from '../../../shared/assistant-types';
import { postAssistantMessage } from '../../clients/assistantClient';
import { ASSISTANT_DEFAULT_ERROR_NOTICE } from '../../constants';
import type {
  ChargingSessionRecord,
  LocationRecord,
  SettingsRecord,
  VehicleRecord
} from '../../data/data-types';
import { createMessage, toAssistantReply } from '../../helpers/assistantHelpers';
import {
  buildAnswerScope,
  buildDashboardContext,
  resolveStatsQuestion
} from '../../helpers/dashboardAssistantHelpers';
import type { AssistantReply, ClientAssistantArea } from '../../types/assistant-types';
import type { SessionFilter } from '../../types/shared-types';

type DashboardAssistantInput = {
  filter: SessionFilter;
  filteredSessions: ChargingSessionRecord[];
  sessions: ChargingSessionRecord[];
  vehicles: VehicleRecord[];
  locations: LocationRecord[];
  settings: SettingsRecord | null;
};

// Answers come from the sessions the dashboard filters show, so the numbers match the cards
export function useDashboardAssistantArea(input: DashboardAssistantInput): ClientAssistantArea {
  const { filter, filteredSessions, sessions, vehicles, locations, settings } = input;

  const requestReply = useCallback(
    async (message: string, history: Turn[]): Promise<AssistantReply> => {
      const context = buildDashboardContext(
        { vehicles, locations, filter },
        Date.now(),
        Intl.DateTimeFormat().resolvedOptions().timeZone
      );
      const result = await postAssistantMessage({ area: 'dashboard', message, history, context });

      // The Worker only sends a dashboard tool to the dashboard area, so any other tool is a bad
      // response
      return toAssistantReply(result, (call) =>
        call.tool === 'askStats'
          ? resolveStatsQuestion(call.args, {
              filteredSessions,
              allSessions: sessions,
              vehicles,
              locations,
              settings,
              selectedVehicle: vehicles.find((vehicle) => vehicle.id === filter.vehicleId) ?? null,
              scope: buildAnswerScope(context)
            })
          : createMessage('notice', ASSISTANT_DEFAULT_ERROR_NOTICE)
      );
    },
    [filter, filteredSessions, sessions, vehicles, locations, settings]
  );

  return useMemo(() => ({ area: 'dashboard', requestReply }), [requestReply]);
}
