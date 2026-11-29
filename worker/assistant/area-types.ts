import type { ToolDefinition } from '../../shared/assistant-tools';

// Bump the version whenever the prompt text or its area's tools change, so logs can tell them apart
export type AssistantPrompt = {
  version: number;
  text: string;
};

// Everything the Worker needs for one assistant area
export type AreaDefinition = {
  prompt: AssistantPrompt;
  tools: ToolDefinition[];
};
