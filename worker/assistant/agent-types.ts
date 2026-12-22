import type { z } from 'zod';
import type { SessionResponse, ToolDefinition } from '../../shared/assistant-tools';

// Bump the version whenever the prompt text, its agent's tools or its final reply change, so logs
// can tell them apart
export type AssistantPrompt = {
  version: number;
  text: string;
};

// Everything the Worker needs for one assistant agent
export type AgentDefinition = {
  prompt: AssistantPrompt;
  // Always holds the respond tool, since the model replies only by calling it
  tools: ToolDefinition[];
  // The shape every final reply must match, checked by the Worker against the respond call's args.
  // Typed to the sessions reply while it is the only agent; a new agent widens it to a union
  outputSchema: z.ZodType<SessionResponse>;
};
