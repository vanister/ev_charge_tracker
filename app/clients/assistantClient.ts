import type { AssistantRequest, AssistantResponse } from '../../shared/assistant-types';
import { assistantResponseSchema } from '../../shared/assistant-tools';
import type { Result } from '../../shared/result-types';
import { failure, success } from '../../shared/resultUtils';

const ASSISTANT_ENDPOINT = '/api/assistant';
// A reply normally takes a few seconds, so this only ends a request that is stuck
const ASSISTANT_TIMEOUT_MS = 30_000;

export async function postAssistantMessage(
  request: AssistantRequest,
  fetchFn: typeof fetch = fetch
): Promise<Result<AssistantResponse>> {
  try {
    const response = await fetchFn(ASSISTANT_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(ASSISTANT_TIMEOUT_MS)
    });

    if (!response.ok) {
      return failure(`Assistant request failed (${response.status})`);
    }

    const parsed = assistantResponseSchema.safeParse(await response.json());

    const result = parsed.success ? success(parsed.data) : failure('Unexpected assistant response');

    return result;
  } catch {
    const result = failure('Could not reach the assistant');

    return result;
  }
}
