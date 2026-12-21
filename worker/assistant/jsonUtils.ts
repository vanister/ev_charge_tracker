import type { Result } from '../../shared/result-types';
import { failure, success } from '../../shared/resultUtils';

export function parseJson(text: string): Result<unknown> {
  try {
    const result = success<unknown>(JSON.parse(text));

    return result;
  } catch {
    const result = failure('Invalid JSON');

    return result;
  }
}
