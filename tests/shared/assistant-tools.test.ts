import { z } from 'zod';
import { describe, expect, it } from 'vitest';
import {
  assistantRequestSchema,
  assistantResponseSchema,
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
const REQUEST = { area: 'sessions', message: 'hi', history: [], context: CONTEXT };

describe('assistant tools schemas', () => {
  it('converts the propose args schema to an object JSON schema', () => {
    const schema = z.toJSONSchema(proposeSessionArgsSchema);

    expect(schema.type).toBe('object');
    expect(Object.keys(schema.properties ?? {})).toContain('energyKwh');
  });

  it('accepts only short handles', () => {
    expect(handleSchema.safeParse('v1').success).toBe(true);
    expect(handleSchema.safeParse('x1').success).toBe(false);
    expect(handleSchema.safeParse('3f2a-uuid').success).toBe(false);
  });

  it('rejects unknown keys on strict objects', () => {
    expect(proposeSessionArgsSchema.safeParse({ action: 'create', extra: 1 }).success).toBe(false);
  });

  it('requires a message and caps its length', () => {
    expect(assistantRequestSchema.safeParse(REQUEST).success).toBe(true);
    expect(assistantRequestSchema.safeParse({ ...REQUEST, message: '   ' }).success).toBe(false);
    expect(assistantRequestSchema.safeParse({ ...REQUEST, message: 'x'.repeat(501) }).success).toBe(
      false
    );
  });

  it('only allows user and assistant turns in the history', () => {
    const history = [{ role: 'tool', text: 'x' }];

    expect(assistantRequestSchema.safeParse({ ...REQUEST, history }).success).toBe(false);
  });

  it('parses each response type and rejects a malformed proposal', () => {
    const proposal = {
      type: 'proposal',
      area: 'sessions',
      tool: 'proposeSession',
      args: { action: 'create' }
    };

    expect(assistantResponseSchema.safeParse({ type: 'reply', text: 'ok' }).success).toBe(true);
    expect(assistantResponseSchema.safeParse(proposal).success).toBe(true);
    expect(
      assistantResponseSchema.safeParse({ type: 'error', code: 'disabled', message: 'off' }).success
    ).toBe(true);
    expect(
      assistantResponseSchema.safeParse({ ...proposal, args: { action: 'delete' } }).success
    ).toBe(false);
  });
});
