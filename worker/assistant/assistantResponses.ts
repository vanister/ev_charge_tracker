import type { AssistantResponse } from '../../shared/assistant-types';
import { toolCallSchema, type ErrorCode, type ToolDefinition } from '../../shared/assistant-tools';
import { parseJson } from './jsonUtils';
import type { ModelOutput } from './modelClient';

// The client shows its own text for each code
export function createErrorResponse(code: ErrorCode): AssistantResponse {
  return { type: 'error', code };
}

// One proposal per reply keeps v1 single turn, so any extra tool calls are ignored. The panel shows its own
// text for a proposal's outcome, so the model's text alongside a tool call is not needed
export function toAssistantResponse(
  output: ModelOutput,
  tools: ToolDefinition[]
): AssistantResponse {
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

  return { type: 'proposal', call: parsed.data };
}

// Models often send null for a field they mean to leave out, which an optional schema field would reject
function dropNulls(value: unknown): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return value;
  }

  // != null keeps 0, false and empty strings, which are real values
  return Object.fromEntries(Object.entries(value).filter(([, field]) => field != null));
}
