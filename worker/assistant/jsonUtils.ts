import type { Result } from '../../shared/result-types';
import { failure, success } from '../../shared/resultUtils';

export function parseJson(text: string): Result<unknown> {
  try {
    return success<unknown>(JSON.parse(text));
  } catch {
    return failure('Invalid JSON');
  }
}
