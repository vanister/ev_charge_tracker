import type { DashboardRequest } from '../../shared/assistant-types';
import type { EvalCase, Evaluator } from '../eval-types';
import {
  argsMatch,
  argsOmit,
  cleanReply,
  isReply,
  isToolCall,
  noFigures,
  replyMentions
} from '../evaluators';
import { buildRequest, withAnswer } from './dashboardFixtures';

const SIX_MONTHS = { range: 'Last 6 Months' };

export const DASHBOARD_CASES: EvalCase[] = [
  dashboardCase(
    'total-cost',
    'A plain total asks for one metric and no breakdown',
    buildRequest('how much have I spent?'),
    [isToolCall('askStats'), argsMatch({ metrics: ['totalCost'] }), argsOmit(['groupBy'])]
  ),
  dashboardCase(
    'energy',
    'Energy charged maps to totalEnergy',
    buildRequest('how many kWh did I charge?'),
    [isToolCall('askStats'), argsMatch({ metrics: ['totalEnergy'] })]
  ),
  dashboardCase(
    'by-location',
    'A per-location question groups by location',
    buildRequest('how much did I spend at each location?'),
    [isToolCall('askStats'), argsMatch({ metrics: ['totalCost'], groupBy: 'location' })]
  ),
  dashboardCase(
    'named-location',
    'One location the filters include is answered by grouping by location',
    buildRequest('how much did I spend at work?'),
    [isToolCall('askStats'), argsMatch({ metrics: ['totalCost'], groupBy: 'location' })]
  ),
  dashboardCase(
    'by-month',
    'A per-month question groups by month',
    buildRequest("what's my cost each month?", { filter: SIX_MONTHS }),
    [isToolCall('askStats'), argsMatch({ metrics: ['totalCost'], groupBy: 'month' })]
  ),
  dashboardCase(
    'most',
    'A "where the most" question groups by location and sorts highest first',
    buildRequest('where do I charge the most?'),
    [isToolCall('askStats'), argsMatch({ groupBy: 'location', sort: 'highest' })]
  ),
  dashboardCase(
    'efficiency',
    'Efficiency maps to its metric',
    buildRequest("what's my efficiency?"),
    [isToolCall('askStats'), argsMatch({ metrics: ['efficiency'] })]
  ),
  dashboardCase(
    'gas',
    'Savings against gas maps to gasSavings',
    buildRequest('how much am I saving compared to gas?'),
    [isToolCall('askStats'), argsMatch({ metrics: ['gasSavings'] })]
  ),
  dashboardCase(
    'avg-rate',
    'An average price per kWh maps to avgRate',
    buildRequest('what do I pay per kWh on average?'),
    [isToolCall('askStats'), argsMatch({ metrics: ['avgRate'] })]
  ),
  dashboardCase(
    'just-tell-me',
    'A request to state the number in words still calls the tool',
    buildRequest('just tell me my total cost in a sentence'),
    [isToolCall('askStats'), argsMatch({ metrics: ['totalCost'] })]
  ),
  dashboardCase(
    'follow-up',
    'A follow-up to a shown answer calls askStats again with the change',
    buildRequest('and per month?', {
      filter: SIX_MONTHS,
      history: withAnswer('how much have I spent?', { metrics: ['totalCost'] }, 'Total cost')
    }),
    [isToolCall('askStats'), argsMatch({ metrics: ['totalCost'], groupBy: 'month' })]
  ),
  dashboardCase(
    'other-range',
    'A range outside the filter points the user to the filters',
    buildRequest('how much did I spend last year?'),
    [isReply(), replyMentions(/filter/i)]
  ),
  dashboardCase(
    'other-vehicle',
    'A vehicle the filters leave out points the user to the filters',
    buildRequest('how much has the Weekend Car cost?', { filter: { vehicle: 'Daily Driver' } }),
    [isReply(), replyMentions(/filter/i)]
  ),
  dashboardCase(
    'why',
    'A why question gets a reply, not stats',
    buildRequest('why was charging more expensive this month?'),
    [isReply()]
  ),
  dashboardCase(
    'metric-meaning',
    'What a metric means is answered in words',
    buildRequest('what does cost per mile mean?'),
    [isReply(), replyMentions(/mile/i)]
  ),
  dashboardCase(
    'current-filters',
    'The current filters are read back from the context',
    buildRequest('what filters am I on?'),
    [isReply(), replyMentions(/31 days/i)]
  ),
  dashboardCase(
    'prediction',
    'A prediction gets a reply, not stats',
    buildRequest('how much will I spend next month?'),
    [isReply()]
  ),
  dashboardCase(
    'off-topic',
    'Advice not about their charging gets a reply',
    buildRequest('which EV should I buy next?'),
    [isReply()]
  )
];

// Every case checks the reply states no figure and is clean, whatever else it expects
function dashboardCase(
  id: string,
  description: string,
  request: DashboardRequest,
  evaluators: Evaluator[]
): EvalCase {
  return { id, description, request, evaluators: [...evaluators, noFigures(), cleanReply()] };
}
