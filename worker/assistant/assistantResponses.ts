import type { AssistantResponse } from '../../shared/assistant-types';
import {
  MAX_ASSISTANT_TEXT_CHARS,
  toolCallSchema,
  type ErrorCode,
  type ToolDefinition
} from '../../shared/assistant-tools';
import { parseJson } from './jsonUtils';
import type { LlmOutput } from './llm-types';

// The client shows its own text for each code
export function createErrorResponse(code: ErrorCode): AssistantResponse {
  return { type: 'error', code };
}

// One tool call per reply keeps v1 single turn, so any extra calls are ignored. The model's text
// alongside a call becomes the card's lead-in
export function toAssistantResponse(output: LlmOutput, tools: ToolDefinition[]): AssistantResponse {
  const text = output.text.trim();
  const [call] = output.toolCalls;

  if (!call) {
    return text ? { type: 'reply', text } : createErrorResponse('model_error');
  }

  // Only the area's own tools count, even though the schema knows every tool
  const tool = tools.find((candidate) => candidate.name === call.name);
  // A tool with no arguments can arrive as an empty string
  const json = parseJson(call.rawArgs.trim() || '{}');
  const parsed =
    tool && json.success
      ? toolCallSchema.safeParse({ tool: tool.name, args: dropNulls(json.data) })
      : undefined;

  if (!parsed?.success) {
    return createErrorResponse('model_error');
  }

  return {
    type: 'tool_call',
    call: parsed.data,
    // Left out when empty, so a client never shows a blank lead-in
    ...(text && { text: text.slice(0, MAX_ASSISTANT_TEXT_CHARS) })
  };
}

// Models often send null for a field they mean to leave out,
// which an optional schema field would reject
function dropNulls(value: unknown): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return value;
  }

  // != null keeps 0, false and empty strings, which are real values
  return Object.fromEntries(Object.entries(value).filter(([, field]) => field != null));
}
