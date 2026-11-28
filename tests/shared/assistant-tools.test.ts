import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  assistantRequestSchema,
  handleSchema,
  proposeSessionArgsSchema
} from '../../shared/assistant-tools';

const CONTEXT = {
  now: '2026-11-28T09:30',
  timeZone: 'America/Chicago',
  mode: 'add',
  vehicles: [],
  locations: []
};

describe('assistant tools schemas', () => {
  it('converts the propose args schema to an object JSON schema', () => {
    const schema = z.toJSONSchema(proposeSessionArgsSchema);

    expect(schema.type).toBe('object');
    expect(Object.keys(schema.properties ?? {})).toContain('energyKwh');
  });

  it('accepts only short handles', () => {
    expect(handleSchema.safeParse('v1').success).toBe(true);
    expect(handleSchema.safeParse('s12').success).toBe(true);
    expect(handleSchema.safeParse('x1').success).toBe(false);
    expect(handleSchema.safeParse('3f2a-uuid').success).toBe(false);
  });

  it('rejects unknown keys on strict objects', () => {
    const result = proposeSessionArgsSchema.safeParse({ action: 'create', extra: 1 });

    expect(result.success).toBe(false);
  });

  it('parses a minimal request and rejects an oversize message', () => {
    const base = { area: 'sessions', history: [], context: CONTEXT };

    expect(assistantRequestSchema.safeParse({ ...base, message: 'hi' }).success).toBe(true);
    expect(assistantRequestSchema.safeParse({ ...base, message: 'x'.repeat(501) }).success).toBe(
      false
    );
  });
});
