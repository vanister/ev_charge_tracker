import type { AssistantRequest, Turn } from '../../shared/assistant-types';
import { MAX_HISTORY_TURNS } from '../../shared/assistant-tools';
import { AREAS } from './areaRegistry';
import type { ModelMessage } from './modelClient';

const ENTITIES: Record<string, string> = { '<': '&lt;', '>': '&gt;' };

// The context rides in the newest user turn only, so the system prompt never changes and older turns carry no stale data
export function buildPrompt(request: AssistantRequest): ModelMessage[] {
  return [
    { role: 'system', content: AREAS[request.area].prompt.text },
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

// Assistant turns are escaped too, since a card's text carries names and notes from the user's data
function toModelMessage(turn: Turn): ModelMessage {
  return { role: turn.role, content: escapeForPrompt(turn.text) };
}
