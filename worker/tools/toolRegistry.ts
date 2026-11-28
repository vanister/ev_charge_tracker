import { z } from 'zod';
import type { AssistantArea } from '../../shared/assistant-contracts';
import { proposeSessionArgsSchema, type ToolDefinition } from '../../shared/assistant-tools';
import type { ModelTool } from '../assistant/modelClient';

const TOOLS_BY_AREA: Record<AssistantArea, ToolDefinition[]> = {
  sessions: [
    {
      area: 'sessions',
      name: 'proposeSession',
      kind: 'propose',
      runsOn: 'client',
      description:
        'Propose creating a charging session, or updating the one being edited. Use handles from the context when a name matches, otherwise the words the user used.',
      argsSchema: proposeSessionArgsSchema
    }
  ]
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
