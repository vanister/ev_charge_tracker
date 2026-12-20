import { z } from 'zod';

const toolArgumentsSchema = z.union([z.string(), z.record(z.string(), z.unknown())]).nullish();

const rawToolCallSchema = z.object({
  name: z.string().optional(),
  arguments: toolArgumentsSchema,
  function: z.object({ name: z.string(), arguments: toolArgumentsSchema }).optional()
});

// A malformed usage block is dropped instead of failing a response that is otherwise fine
const usageSchema = z
  .object({
    prompt_tokens: z.number(),
    completion_tokens: z.number(),
    neurons: z.number().optional()
  })
  .nullish()
  .catch(undefined);

// The documented Workers AI shape is { response, tool_calls }; the OpenAI-style choices shape is
// tolerated too. With response_format set, response can arrive as the already parsed JSON object
export const workersAiResponseSchema = z.object({
  response: z.union([z.string(), z.record(z.string(), z.unknown())]).nullish(),
  tool_calls: z.array(rawToolCallSchema).nullish(),
  choices: z
    .array(
      z.object({
        message: z.object({
          content: z.string().nullish(),
          tool_calls: z.array(rawToolCallSchema).nullish()
        })
      })
    )
    .nullish(),
  usage: usageSchema
});

export type RawToolCall = z.infer<typeof rawToolCallSchema>;
export type RawUsage = z.infer<typeof usageSchema>;
