import type { ZodIssue } from 'zod';
import type { ToolDefinition } from '../../shared/assistant-tools';
import type { Result } from '../../src/types/shared-types';
import { failure, success } from '../../src/utilities/resultUtils';
import { parseJson } from './jsonUtils';

// Required fields cannot be dropped, so a bad value in one makes the whole call unusable
const REQUIRED_FIELDS = ['action'];

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function collectInvalidKeys(issues: ZodIssue[]): string[] {
  return issues.flatMap((issue) => {
    if (issue.code === 'unrecognized_keys') {
      return issue.keys;
    }

    return typeof issue.path[0] === 'string' ? [issue.path[0]] : [];
  });
}

function omitKeys(value: Record<string, unknown>, keys: string[]): Record<string, unknown> {
  return Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)));
}

export function validateToolArgs(tool: ToolDefinition, rawArgs: string): Result<unknown> {
  // A tool with no arguments is streamed as an empty string
  const json = parseJson(rawArgs.trim() || '{}');

  if (!json.success || !isPlainObject(json.data)) {
    return failure('Tool arguments are not a JSON object');
  }

  const first = tool.argsSchema.safeParse(json.data);

  if (first.success) {
    return success(first.data);
  }

  const invalidKeys = collectInvalidKeys(first.error.issues);

  if (invalidKeys.some((key) => REQUIRED_FIELDS.includes(key))) {
    return failure('A required tool argument is invalid');
  }

  const cleaned = omitKeys(json.data, invalidKeys);

  if (Object.keys(cleaned).length === 0) {
    return failure('No usable tool arguments');
  }

  const second = tool.argsSchema.safeParse(cleaned);

  return second.success ? success(second.data) : failure('Tool arguments are not usable');
}
