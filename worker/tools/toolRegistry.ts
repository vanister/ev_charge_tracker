import { z } from 'zod';
import type { AssistantArea } from '../../shared/assistant-contracts';
import {
  findSessionsArgsSchema,
  proposeSessionArgsSchema,
  type ToolDefinition
} from '../../shared/assistant-tools';
import type { ModelTool } from '../assistant/modelClient';

const SESSION_TOOLS: ToolDefinition[] = [
  {
    area: 'sessions',
    name: 'proposeSession',
    kind: 'propose',
    runsOn: 'client',
    description:
      'Propose creating or updating a charging session. Use handles from the context when a name matches, otherwise the words the user used.',
    argsSchema: proposeSessionArgsSchema
  },
  {
    area: 'sessions',
    name: 'findSessions',
    kind: 'read',
    runsOn: 'client',
    description:
      "Look up the user's recorded sessions by date range, vehicle or location. Use it when the user refers to a session that is not in the context.",
    argsSchema: findSessionsArgsSchema
  }
];

const TOOLS_BY_AREA: Record<AssistantArea, ToolDefinition[]> = {
  sessions: SESSION_TOOLS
};

// Only the request's own area is exposed so the prompt stays small
export function getToolsForArea(area: AssistantArea): ToolDefinition[] {
  return TOOLS_BY_AREA[area];
}

export function toModelTools(tools: ToolDefinition[]): ModelTool[] {
  return tools.map((tool) => {
    // The model's tool format has no use for the schema dialect marker
    const { $schema: _dialect, ...parameters } = z.toJSONSchema(tool.argsSchema);

    return { name: tool.name, description: tool.description, parameters };
  });
}
