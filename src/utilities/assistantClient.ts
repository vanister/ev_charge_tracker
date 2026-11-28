import type { AssistantEvent, AssistantRequest } from '../../shared/assistant-contracts';
import type { Result } from '../types/shared-types';
import { failure, success } from './resultUtils';

const ASSISTANT_ENDPOINT = '/api/assistant';
const EVENT_TYPES: AssistantEvent['type'][] = [
  'text_delta',
  'proposal',
  'tool_call',
  'error',
  'done'
];

function isAssistantEvent(value: unknown): value is AssistantEvent {
  return (
    !!value &&
    typeof value === 'object' &&
    EVENT_TYPES.includes((value as { type: AssistantEvent['type'] }).type)
  );
}

function parseEventLine(line: string): Result<AssistantEvent> {
  try {
    const parsed: unknown = JSON.parse(line);

    return isAssistantEvent(parsed) ? success(parsed) : failure('Unexpected assistant event');
  } catch {
    return failure('Malformed assistant event');
  }
}

export async function* streamAssistant(
  request: AssistantRequest,
  fetchFn: typeof fetch = fetch,
  signal?: AbortSignal
): AsyncGenerator<Result<AssistantEvent>> {
  let response: Response;

  try {
    response = await fetchFn(ASSISTANT_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal
    });
  } catch {
    // An abort is the caller's own doing, so it ends without a failure
    if (!signal?.aborted) {
      yield failure('Could not reach the assistant');
    }

    return;
  }

  if (!response.ok || !response.body) {
    yield failure(`Assistant request failed (${response.status})`);
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) {
        break;
      }

      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      // The last piece may be an incomplete line, so keep it for the next read
      buffer = lines.pop() ?? '';

      for (const line of lines.filter((candidate) => candidate.trim())) {
        const event = parseEventLine(line);

        yield event;

        if (!event.success) {
          return;
        }
      }
    }

    if (buffer.trim()) {
      yield parseEventLine(buffer);
    }
  } catch {
    if (!signal?.aborted) {
      yield failure('The assistant connection was interrupted');
    }
  } finally {
    reader.releaseLock();
  }
}
