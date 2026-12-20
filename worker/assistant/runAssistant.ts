import type { AssistantRequest } from '../../shared/assistant-types';
import type { ErrorCode } from '../../shared/assistant-tools';
import { AREAS } from './areaRegistry';
import { createErrorResponse, toAssistantResponse } from './assistantResponses';
import { buildPrompt } from './buildPrompt';
import type { LlmErrorKind } from './llm-types';
import { toLlmTools, toModelSchema } from './llmClient';
import type { AssistantDeps, AssistantRun } from './run-assistant-types';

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
): Promise<AssistantRun> {
  const area = AREAS[request.area];
  const result = await deps.llm.run({
    messages: buildPrompt(request),
    tools: toLlmTools(area.tools),
    maxTokens: deps.config.maxOutputTokens,
    responseSchema: deps.config.structuredOutput ? toModelSchema(area.finalSchema) : undefined
  });

  return {
    area: request.area,
    promptVersion: area.prompt.version,
    response: result.success
      ? toAssistantResponse(result.data, area)
      : createErrorResponse(LLM_ERROR_CODES[result.error]),
    usage: result.success ? result.data.usage : undefined
  };
}
