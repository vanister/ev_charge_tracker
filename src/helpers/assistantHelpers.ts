import type {
  AssistantRequest,
  AssistantResponse,
  SessionContext,
  Turn
} from '../../shared/assistant-types';
import {
  MAX_ASSISTANT_TEXT_CHARS,
  MAX_HISTORY_TURNS,
  type ProposeSessionArgs
} from '../../shared/assistant-tools';
import type { Result } from '../../shared/result-types';
import { ASSISTANT_DEFAULT_ERROR_NOTICE, ASSISTANT_ERROR_NOTICES } from '../constants';
import type { AssistantMessage, AssistantReply } from '../types/assistant-types';
import { generateId } from '../utilities/dataUtils';

const NO_REPLY: AssistantReply = { isDisabled: false };
// Each exchange is a user turn and an assistant turn
const MAX_HISTORY_EXCHANGES = Math.floor(MAX_HISTORY_TURNS / 2);

export function createMessage(
  role: AssistantMessage['role'],
  text: string,
  extras: Partial<Omit<AssistantMessage, 'id' | 'role' | 'text'>> = {}
): AssistantMessage {
  return { id: generateId(), role, text, ...extras };
}

export function buildAssistantRequest(
  message: string,
  history: Turn[],
  context: SessionContext
): AssistantRequest {
  return { area: 'sessions', message, history, context };
}

// Only user messages that got an assistant reply are kept, so turns alternate as the model expects
export function toHistory(messages: AssistantMessage[]): Turn[] {
  return messages
    .slice(1)
    .map((reply, index) => [messages[index], reply] as const)
    .filter(([message, reply]) => message.role === 'user' && reply.role === 'assistant')
    .slice(-MAX_HISTORY_EXCHANGES)
    .flatMap(([message, reply]): Turn[] => [
      { role: 'user', text: message.text },
      { role: 'assistant', text: reply.text.slice(0, MAX_ASSISTANT_TEXT_CHARS) }
    ]);
}

// Turns a round trip into what the panel shows
export function toAssistantReply(
  result: Result<AssistantResponse>,
  resolve: (args: ProposeSessionArgs) => AssistantMessage
): AssistantReply {
  if (!result.success) {
    return { ...NO_REPLY, message: createMessage('notice', ASSISTANT_DEFAULT_ERROR_NOTICE) };
  }

  const response = result.data;

  if (response.type === 'error') {
    return response.code === 'disabled'
      ? { isDisabled: true }
      : { ...NO_REPLY, message: toNotice(ASSISTANT_ERROR_NOTICES[response.code]) };
  }

  const message =
    response.type === 'reply' ? createMessage('assistant', response.text) : resolve(response.args);

  return { ...NO_REPLY, message };
}

function toNotice(text: string | undefined): AssistantMessage | undefined {
  return text ? createMessage('notice', text) : undefined;
}
