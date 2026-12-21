import type { AssistantRequest } from '../../shared/assistant-types';
import type { ErrorCode } from '../../shared/assistant-tools';
import { AGENTS } from './agentRegistry';
import { createErrorResponse, toAssistantResponse } from './assistantResponses';
import { buildPrompt } from './buildPrompt';
import type { LlmErrorKind, LlmInput } from './llm-types';
import { toLlmTools, toModelSchema } from './llmClient';
import type { AssistantDeps, AssistantRunResult } from './run-assistant-types';

const LLM_ERROR_CODES: Record<LlmErrorKind, ErrorCode> = {
  quota: 'quota_exhausted',
  capacity: 'unavailable',
  model: 'model_error'
};

// The assistant's single turn with no HTTP in it, so the endpoint and the evals run the same path.
// The request must already be validated
export async function runAssistant(
  request: AssistantRequest,
  deps: AssistantDeps
): Promise<AssistantRunResult> {
  const agent = AGENTS[request.area];
  const input: LlmInput = {
    messages: buildPrompt(request),
    tools: agent.tools && toLlmTools(agent.tools),
    maxTokens: deps.config.maxOutputTokens,
    responseSchema: deps.config.structuredOutput ? toModelSchema(agent.outputSchema) : undefined
  };

  const result = await deps.llm.run(input);

  const usage = result.success ? result.data.usage : undefined;
  const assistantResponse = result.success
    ? toAssistantResponse(result.data, agent)
    : createErrorResponse(LLM_ERROR_CODES[result.error]);

  const runResult: AssistantRunResult = {
    area: request.area,
    promptVersion: agent.prompt.version,
    response: assistantResponse,
    usage: usage
  };

  return runResult;
}
