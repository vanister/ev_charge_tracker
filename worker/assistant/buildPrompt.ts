import type { AssistantArea, AssistantRequest, Turn } from '../../shared/assistant-contracts';
import { MAX_HISTORY_TURNS } from '../../shared/assistant-tools';
import type { ModelMessage } from './modelClient';
import { SESSIONS_SYSTEM_PROMPT } from './prompts/sessions';

const SYSTEM_PROMPTS: Record<AssistantArea, string> = {
  sessions: SESSIONS_SYSTEM_PROMPT
};

const ENTITIES: Record<string, string> = { '<': '&lt;', '>': '&gt;' };

// The context rides in the newest user turn only, so the system prompt never changes and older turns carry no stale data
export function buildPrompt(request: AssistantRequest): ModelMessage[] {
  return [
    { role: 'system', content: SYSTEM_PROMPTS[request.area] },
    ...request.history.slice(-MAX_HISTORY_TURNS).map(toModelMessage),
    {
      role: 'user',
      content: `<context>${escapeForPrompt(JSON.stringify(request.context))}</context>\nuser message: ${escapeForPrompt(request.message)}`
    }
  ];
}

// Angle brackets are enough to stop a tag being forged. Ampersands stay as typed so names like R&D survive the round trip
export function escapeForPrompt(text: string): string {
  return text.replace(/[<>]/g, (char) => ENTITIES[char]);
}

function toModelMessage(turn: Turn): ModelMessage {
  return {
    role: turn.role,
    content: turn.role === 'user' ? escapeForPrompt(turn.text) : turn.text
  };
}
