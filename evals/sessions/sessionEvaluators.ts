import { FIND_SESSIONS_TOOL_NAME } from '../../worker/assistant/tools/sessionTools';
import type { Evaluator } from '../eval-types';
import { anyOf, callsTool } from '../evaluators';

// Results a lookup that never ran cannot have given, such as finding nothing or a total
const LOOKUP_RESULT_CLAIM =
  /(?:could|did)(?: not|n['’]t) find|(?:unable|able) to find any|found (?:no|none|nothing)\b|\bno (?:\w+ )?(?:sessions|records)\b|there (?:is|are|was|were) no\b|\d\s*kWh/i;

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

export function noLookupResultClaim(): Evaluator {
  const evaluator: Evaluator = {
    name: 'noLookupResultClaim',
    evaluate: ({ response }) => {
      const text = response.type === 'final' && 'text' in response.reply ? response.reply.text : '';
      const evalScore = LOOKUP_RESULT_CLAIM.test(text ?? '')
        ? { score: 0, reason: `claims a result: ${text}` }
        : { score: 1 };

      return evalScore;
    }
  };

  return evaluator;
}
