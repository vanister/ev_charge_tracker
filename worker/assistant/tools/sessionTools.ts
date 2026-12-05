import { proposeSessionArgsSchema, type ToolDefinition } from '../../../shared/assistant-tools';

export const SESSION_TOOLS: ToolDefinition[] = [
  {
    name: 'proposeSession',
    description:
      'Propose adding a charging session, or changing one listed in the context. Refer to vehicles, locations and sessions by their id from the context.',
    argsSchema: proposeSessionArgsSchema
  }
];
