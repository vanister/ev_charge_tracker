import type { AskStatsArgs } from '../../shared/assistant-tools';
import type { DashboardContext, DashboardRequest, Turn } from '../../shared/assistant-types';
import { EVAL_TIME_ZONE } from '../evalTimeZone';

type BuildRequestOptions = {
  filter?: Partial<DashboardContext['filter']>;
  history?: Turn[];
};

// Saturday 2026-11-28 09:30 in Los Angeles, the same moment as the sessions suite
const NOW = '2026-11-28T09:30';
const VEHICLES = ['Daily Driver', 'Weekend Car'];
const LOCATIONS = ['Home', 'Work', 'DC Fast Charger', 'Other'];
const DEFAULT_FILTER: DashboardContext['filter'] = {
  range: 'Last 31 Days',
  vehicle: null,
  location: null
};
const ANSWER_SHOWN = 'The app showed the answer to the user.';

export function buildRequest(message: string, options: BuildRequestOptions = {}): DashboardRequest {
  return {
    area: 'dashboard',
    message,
    history: options.history ?? [],
    context: {
      now: NOW,
      timeZone: EVAL_TIME_ZONE,
      filter: { ...DEFAULT_FILTER, ...options.filter },
      vehicles: VEHICLES,
      locations: LOCATIONS
    }
  };
}

// This is the history shape the app must send after an answer card: the call, a result that only
// says it was shown, then the card's title
export function withAnswer(userText: string, args: AskStatsArgs, title: string): Turn[] {
  return [
    { role: 'user', text: userText },
    { role: 'assistant', toolCallId: 'answer-1', call: { tool: 'askStats', args } },
    { role: 'tool', toolCallId: 'answer-1', text: ANSWER_SHOWN },
    { role: 'assistant', text: title }
  ];
}
