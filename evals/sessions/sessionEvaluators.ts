import { FIND_SESSIONS_TOOL_NAME } from '../../worker/assistant/tools/sessionTools';
import type { Evaluator } from '../eval-types';
import { anyOf, callsTool } from '../evaluators';

type Days = { from?: string; to?: string };

// More than one pair of days can cover the question, such as an end left out or set to today
export function findsSessions(days: Days[], expected: Record<string, unknown> = {}): Evaluator {
  const options = days.map(({ from, to }) =>
    callsTool(FIND_SESSIONS_TOOL_NAME, { ...expected, from, to })
  );
  // One name, since anyOf would repeat it for every pair
  const evaluator: Evaluator = { ...anyOf(...options), name: 'callsTool' };

  return evaluator;
}
