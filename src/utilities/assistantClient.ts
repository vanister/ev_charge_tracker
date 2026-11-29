import type { AssistantRequest, AssistantResponse } from '../../shared/assistant-types';
import { assistantResponseSchema } from '../../shared/assistant-tools';
import type { Result } from '../../shared/result-types';
import { failure, success } from '../../shared/resultUtils';

const ASSISTANT_ENDPOINT = '/api/assistant';

export async function postAssistantMessage(
  request: AssistantRequest,
  fetchFn: typeof fetch = fetch
): Promise<Result<AssistantResponse>> {
  try {
    const response = await fetchFn(ASSISTANT_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request)
    });

    if (!response.ok) {
      return failure(`Assistant request failed (${response.status})`);
    }

    const parsed = assistantResponseSchema.safeParse(await response.json());

    return parsed.success ? success(parsed.data) : failure('Unexpected assistant response');
  } catch {
    return failure('Could not reach the assistant');
  }
}
