import type { AssistantArea, AssistantResponse } from '../../shared/assistant-types';
import type { AssistantConfig } from './assistantConfig';
import type { LlmClient, LlmUsage } from './llm-types';

// The config is read once by the caller and shared with the LLM client built from it
export type AssistantDeps = { llm: LlmClient; config: AssistantConfig };

// One assistant turn. Usage is kept for evals and never logged
export type AssistantRunResult = {
  area: AssistantArea;
  promptVersion: number;
  response: AssistantResponse;
  usage?: LlmUsage;
};
