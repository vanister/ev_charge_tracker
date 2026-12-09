import { askStatsArgsSchema, type ToolDefinition } from '../../../shared/assistant-tools';

export const DASHBOARD_TOOLS: ToolDefinition[] = [
  {
    name: 'askStats',
    description:
      'Show the user charging stats for the sessions in their dashboard filters. The app computes every number.',
    argsSchema: askStatsArgsSchema
  }
];
