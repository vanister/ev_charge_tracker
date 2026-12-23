import { FIND_SESSIONS_TOOL_NAME } from '../../worker/assistant/tools/sessionTools';
import type { Evaluator } from '../eval-types';
import { anyOf, callsTool } from '../evaluators';

// More than one range can cover the question, and leaving it out covers everything
export function findsWithRange(
  ranges: (string | undefined)[],
  expected: Record<string, unknown>
): Evaluator {
  const options = ranges.map((range) => callsTool(FIND_SESSIONS_TOOL_NAME, { ...expected, range }));
  // One name, since anyOf would repeat it for every range
  const evaluator: Evaluator = { ...anyOf(...options), name: 'callsTool' };

  return evaluator;
}
