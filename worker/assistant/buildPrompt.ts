import type { AssistantArea, AssistantRequest, Turn } from '../../shared/assistant-contracts';
import { MAX_HISTORY_TURNS } from './assistantLimits';
import type { ModelMessage } from './modelClient';
import { SESSIONS_SYSTEM_PROMPT } from './prompts/sessions';

const SYSTEM_PROMPTS: Record<AssistantArea, string> = {
  sessions: SESSIONS_SYSTEM_PROMPT
};

const TOOL_RESULT_CONTINUATION = 'Continue with the tool result.';

const ENTITIES: Record<string, string> = { '<': '&lt;', '>': '&gt;' };

// Angle brackets are enough to stop a tag being forged. Ampersands stay as typed so names like R&D survive the round trip
export function escapeForPrompt(text: string): string {
  return text.replace(/[<>]/g, (char) => ENTITIES[char]);
}

function renderContext(request: AssistantRequest): string {
  return `<context>${escapeForPrompt(JSON.stringify(request.context))}</context>`;
}

function toModelMessage(turn: Turn): ModelMessage {
  switch (turn.role) {
    case 'user':
      return { role: 'user', content: escapeForPrompt(turn.text) };
    case 'assistant':
      return { role: 'assistant', content: turn.text };
    case 'tool_call':
      return {
        role: 'assistant',
        content: '',
        tool_calls: [
          {
            id: turn.callId,
            type: 'function',
            function: { name: turn.tool, arguments: JSON.stringify(turn.args) }
          }
        ]
      };
    case 'tool_result':
      return {
        role: 'tool',
        tool_call_id: turn.callId,
        content: escapeForPrompt(JSON.stringify(turn.result))
      };
  }
}

// Capping the history can cut a call off from its result, and a lone result is not a valid message
function dropLeadingToolResults(turns: Turn[]): Turn[] {
  const firstValid = turns.findIndex((turn) => turn.role !== 'tool_result');

  return firstValid === -1 ? [] : turns.slice(firstValid);
}

function buildToolResultMessages(request: AssistantRequest): ModelMessage[] {
  if (!request.toolResult) {
    return [];
  }

  return [
    {
      role: 'tool',
      tool_call_id: request.toolResult.callId,
      content: escapeForPrompt(JSON.stringify(request.toolResult.result))
    }
  ];
}

function buildNewestUserMessage(request: AssistantRequest): ModelMessage {
  const context = renderContext(request);

  // A request that only answers a tool call has no new user text
  if (!request.message) {
    return { role: 'user', content: `${context}\n${TOOL_RESULT_CONTINUATION}` };
  }

  return { role: 'user', content: `${context}\nuser message: ${escapeForPrompt(request.message)}` };
}

export function buildPrompt(request: AssistantRequest): ModelMessage[] {
  const history = dropLeadingToolResults(request.history.slice(-MAX_HISTORY_TURNS));

  return [
    { role: 'system', content: SYSTEM_PROMPTS[request.area] },
    ...history.map(toModelMessage),
    ...buildToolResultMessages(request),
    buildNewestUserMessage(request)
  ];
}
