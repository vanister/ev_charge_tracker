import { z } from 'zod';

const toolArgumentsSchema = z.union([z.string(), z.record(z.string(), z.unknown())]).nullish();

const rawToolCallSchema = z.object({
  name: z.string().optional(),
  arguments: toolArgumentsSchema,
  function: z.object({ name: z.string(), arguments: toolArgumentsSchema }).optional()
});

// The documented Workers AI shape is { response, tool_calls }; the OpenAI-style choices shape is
// tolerated too
export const workersAiResponseSchema = z.object({
  response: z.string().nullish(),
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
    .nullish()
});

export type RawToolCall = z.infer<typeof rawToolCallSchema>;
