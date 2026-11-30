import { z } from 'zod';
import { describe, expect, it } from 'vitest';
import {
  assistantRequestSchema,
  assistantResponseSchema,
  proposeSessionArgsSchema
} from '../../shared/assistant-tools';

const CONTEXT = {
  now: '2026-11-28T09:30',
  timeZone: 'America/Chicago',
  vehicles: [],
  locations: [],
  sessions: [],
  hasMoreSessions: false
};
const REQUEST = { area: 'sessions', message: 'hi', history: [], context: CONTEXT };

describe('assistant tools schemas', () => {
  it('converts the propose args schema to an object JSON schema', () => {
    const schema = z.toJSONSchema(proposeSessionArgsSchema);

    expect(schema.type).toBe('object');
    expect(Object.keys(schema.properties ?? {})).toEqual(
      expect.arrayContaining(['sessionId', 'vehicleId', 'locationId', 'energyKwh'])
    );
  });

  it('drops fields the model invents from tool arguments', () => {
    expect(proposeSessionArgsSchema.safeParse({ action: 'create', extra: 1 })).toEqual({
      success: true,
      data: { action: 'create' }
    });
  });

  it('requires a message and caps its length', () => {
    expect(assistantRequestSchema.safeParse(REQUEST).success).toBe(true);
    expect(assistantRequestSchema.safeParse({ ...REQUEST, message: '   ' }).success).toBe(false);
    expect(assistantRequestSchema.safeParse({ ...REQUEST, message: 'x'.repeat(501) }).success).toBe(
      false
    );
  });

  it('caps the sessions sent as context', () => {
    const session = {
      id: 'a1b2c',
      vehicleId: 'd3e4f',
      locationId: '01234',
      energyKwh: 1,
      ratePerKwh: 0.1,
      chargedAt: '2026-11-28T09:30'
    };
    const sessions = Array.from({ length: 31 }, () => session);

    expect(
      assistantRequestSchema.safeParse({ ...REQUEST, context: { ...CONTEXT, sessions } }).success
    ).toBe(false);
  });

  it('only allows user and assistant turns in the history', () => {
    expect(
      assistantRequestSchema.safeParse({ ...REQUEST, history: [{ role: 'tool', text: 'x' }] })
        .success
    ).toBe(false);
  });

  it('parses each response type and rejects a malformed proposal', () => {
    const proposal = {
      type: 'proposal',
      call: { tool: 'proposeSession', args: { action: 'create' } }
    };

    expect(assistantResponseSchema.safeParse({ type: 'reply', text: 'ok' }).success).toBe(true);
    expect(assistantResponseSchema.safeParse(proposal).success).toBe(true);
    expect(
      assistantResponseSchema.safeParse({ type: 'error', code: 'disabled', message: 'off' }).success
    ).toBe(true);
    expect(
      assistantResponseSchema.safeParse({
        ...proposal,
        call: { tool: 'proposeSession', args: { action: 'delete' } }
      }).success
    ).toBe(false);
    expect(
      assistantResponseSchema.safeParse({
        ...proposal,
        call: { tool: 'deleteEverything', args: {} }
      }).success
    ).toBe(false);
  });
});
