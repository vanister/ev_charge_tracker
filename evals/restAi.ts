import { z } from 'zod';

const API_URL = 'https://api.cloudflare.com/client/v4/accounts';

// Stands in when no token is in the environment: a cloud session's proxy puts the real one on the
// request after it leaves the machine
const PROXY_TOKEN = 'added-by-proxy';

const restResponseSchema = z.object({
  result: z.unknown(),
  success: z.boolean(),
  errors: z.array(z.object({ code: z.number(), message: z.string() })).default([])
});

// Workers AI over HTTPS, shaped like the AI binding, for machines that can't run `wrangler login`
export function createRestAi(accountId: string, apiToken?: string): Ai {
  // `||` so an empty token variable counts as none
  const token = apiToken || PROXY_TOKEN;

  const restAi = {
    run: (model: string, inputs: unknown) =>
      runModel(accountId, token, model, inputs).catch(reportError)
  } as unknown as Ai;

  return restAi;
}

// Throws like the binding does, with the error code in the message, so the Worker's client can
// tell a used-up quota from a failed model call
async function runModel(
  accountId: string,
  apiToken: string,
  model: string,
  inputs: unknown
): Promise<unknown> {
  const response = await fetch(`${API_URL}/${accountId}/ai/run/${model}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(inputs)
  });
  const body = restResponseSchema.safeParse(await response.json().catch(() => undefined));

  if (!body.success) {
    throw new Error(`Workers AI returned ${response.status} without a readable body`);
  }

  if (!body.data.success) {
    const errors = body.data.errors.map((error) => `${error.code}: ${error.message}`).join(', ');

    throw new Error(`Workers AI returned ${response.status}: ${errors}`);
  }

  return body.data.result;
}

// The Worker's client keeps only the kind of error, so without this a bad token or account id
// would look like a model that fails every case
function reportError(error: unknown): never {
  console.warn(error instanceof Error ? error.message : `${error}`);
  throw error;
}
