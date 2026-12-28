import { sessionResponseSchema } from '../../shared/assistant-tools';
import type { AssistantArea } from '../../shared/assistant-types';
import type { AgentDefinition } from './agent-types';
import { SESSIONS_PROMPT } from './prompts/sessions';
import { SESSION_TOOLS } from './tools/sessionTools';

// A new agent adds one entry here: its prompt, the tools the model may call and its final reply
export const AGENTS: Record<AssistantArea, AgentDefinition> = {
  sessions: {
    prompt: SESSIONS_PROMPT,
    tools: SESSION_TOOLS,
    outputSchema: sessionResponseSchema
  }
};
