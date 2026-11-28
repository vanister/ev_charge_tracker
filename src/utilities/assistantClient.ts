import type { AssistantRequest, AssistantResponse } from '../../shared/assistant-contracts';
import { assistantResponseSchema } from '../../shared/assistant-tools';
import type { Result } from '../../shared/result-types';
import { failure, success } from '../../shared/resultUtils';

const ASSISTANT_ENDPOINT = '/api/assistant';

export async function postAssistantMessage(
  request: AssistantRequest,
  fetchFn: typeof fetch = fetch
): Promise<Result<AssistantResponse>> {
  const response = await sendRequest(request, fetchFn);

  return response.success ? parseResponse(response.data) : response;
}

async function sendRequest(
  request: AssistantRequest,
  fetchFn: typeof fetch
): Promise<Result<Response>> {
  try {
    const response = await fetchFn(ASSISTANT_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request)
    });

    return response.ok
      ? success(response)
      : failure(`Assistant request failed (${response.status})`);
  } catch {
    return failure('Could not reach the assistant');
  }
}

async function parseResponse(response: Response): Promise<Result<AssistantResponse>> {
  try {
    const parsed = assistantResponseSchema.safeParse(await response.json());

    return parsed.success ? success(parsed.data) : failure('Unexpected assistant response');
  } catch {
    return failure('Malformed assistant response');
  }
}
