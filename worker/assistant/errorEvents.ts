import type { AssistantEvent, ErrorCode } from '../../shared/assistant-contracts';

const ERROR_MESSAGES: Record<ErrorCode, string> = {
  invalid_request: 'The request was not valid.',
  disabled: 'The assistant is turned off.',
  rate_limited: 'Too many requests.',
  quota_exhausted: 'The daily model allowance is used up.',
  model_error: 'The model returned an unusable response.',
  unavailable: 'The model is temporarily out of capacity.'
};

export function createErrorEvent(code: ErrorCode): AssistantEvent {
  return { type: 'error', code, message: ERROR_MESSAGES[code] };
}
