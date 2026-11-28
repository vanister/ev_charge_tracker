import type { Result } from '../../src/types/shared-types';
import { failure, success } from '../../src/utilities/resultUtils';

export function parseJson(text: string): Result<unknown> {
  try {
    return success<unknown>(JSON.parse(text));
  } catch {
    return failure('Invalid JSON');
  }
}
