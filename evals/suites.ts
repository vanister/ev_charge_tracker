import { DASHBOARD_CASES } from './dashboard/dashboardCases';
import type { EvalCase } from './eval-types';
import { SESSION_CASES } from './sessions/sessionCases';

export const DEFAULT_K = 3;
// Per suite run. 5 cases at k = 5 is about 580 neurons at worst, under a tenth of the 10,000
// daily neurons, which production shares
export const MAX_NEURONS = 1_000;

// A new suite adds one entry here. Importing it only builds the cases and pins TZ, so an MCP
// server can import the list too
export const SUITES: Record<string, EvalCase[]> = {
  sessions: SESSION_CASES,
  dashboard: DASHBOARD_CASES
};
