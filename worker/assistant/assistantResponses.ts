import type { AssistantResponse } from '../../shared/assistant-contracts';
import type { ErrorCode, ProposeSessionArgs, ToolDefinition } from '../../shared/assistant-tools';
import type { ModelOutput } from './modelClient';
import { validateToolArgs } from './validateToolArgs';

const ERROR_MESSAGES: Record<ErrorCode, string> = {
  invalid_request: 'The request was not valid.',
  disabled: 'The assistant is turned off.',
  rate_limited: 'Too many requests.',
  quota_exhausted: 'The daily model allowance is used up.',
  model_error: 'The model returned an unusable response.',
  unavailable: 'The model is temporarily out of capacity.'
};

export function createErrorResponse(code: ErrorCode): AssistantResponse {
  return { type: 'error', code, message: ERROR_MESSAGES[code] };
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
  const args = tool ? validateToolArgs(tool, call.rawArgs) : undefined;

  if (!tool || !args?.success) {
    return createErrorResponse('model_error');
  }

  return {
    type: 'proposal',
    area: tool.area,
    tool: 'proposeSession',
    args: args.data as ProposeSessionArgs
  };
}
