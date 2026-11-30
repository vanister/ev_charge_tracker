import type { AssistantResponse } from '../../shared/assistant-types';
import type { ErrorCode, ProposeSessionArgs, ToolDefinition } from '../../shared/assistant-tools';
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

  const tool = tools.find((candidate) => candidate.name === call.name);
  // A tool with no arguments can arrive as an empty string
  const json = parseJson(call.rawArgs.trim() || '{}');
  const args = tool && json.success ? tool.argsSchema.safeParse(json.data) : undefined;

  if (!args?.success) {
    return createErrorResponse('model_error');
  }

  return {
    type: 'proposal',
    tool: 'proposeSession',
    args: args.data as ProposeSessionArgs
  };
}
