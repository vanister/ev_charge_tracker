import { z } from 'zod';
import { describe, expect, it } from 'vitest';
import {
  askStatsArgsSchema,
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
const DASHBOARD_CONTEXT = {
  now: '2026-11-28T09:30',
  timeZone: 'America/Chicago',
  filter: { range: 'Last 31 Days', vehicle: null, location: 'Home' },
  vehicles: ['Daily Driver'],
  locations: ['Home', 'Work']
};
const DASHBOARD_REQUEST = { ...REQUEST, area: 'dashboard', context: DASHBOARD_CONTEXT };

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

  it('accepts text, tool call and tool result turns and rejects malformed ones', () => {
    const call = { tool: 'proposeSession', args: { action: 'create' } };
    const accepts = (history: unknown[]) =>
      assistantRequestSchema.safeParse({ ...REQUEST, history }).success;

    expect(
      accepts([
        { role: 'user', text: 'add 30' },
        { role: 'assistant', toolCallId: 'a1-b2', call },
        { role: 'tool', toolCallId: 'a1-b2', text: 'The user approved it and it is saved.' },
        { role: 'assistant', text: 'Here is what I have.' }
      ])
    ).toBe(true);
    expect(accepts([{ role: 'tool', text: 'x' }])).toBe(false);
    expect(accepts([{ role: 'tool', toolCallId: 'a1', text: 'x'.repeat(1001) }])).toBe(false);
    expect(accepts([{ role: 'assistant', toolCallId: '</context>', call }])).toBe(false);
    expect(
      accepts([
        { role: 'assistant', toolCallId: 'a1', call: { tool: 'deleteEverything', args: {} } }
      ])
    ).toBe(false);
    expect(accepts([{ role: 'assistant', toolCallId: 'a1', call, text: 'both' }])).toBe(false);
    expect(accepts(Array.from({ length: 17 }, () => ({ role: 'user', text: 'x' })))).toBe(false);
  });

  it('parses each response type and rejects a malformed tool call', () => {
    const toolCall = {
      type: 'tool_call',
      call: { tool: 'proposeSession', args: { action: 'create' } }
    };

    expect(assistantResponseSchema.safeParse({ type: 'reply', text: 'ok' }).success).toBe(true);
    expect(assistantResponseSchema.safeParse(toolCall).success).toBe(true);
    expect(assistantResponseSchema.safeParse({ ...toolCall, type: 'proposal' }).success).toBe(
      false
    );
    expect(
      assistantResponseSchema.safeParse({ type: 'error', code: 'disabled', message: 'off' }).success
    ).toBe(true);
    expect(
      assistantResponseSchema.safeParse({
        ...toolCall,
        call: { tool: 'proposeSession', args: { action: 'delete' } }
      }).success
    ).toBe(false);
    expect(
      assistantResponseSchema.safeParse({
        ...toolCall,
        call: { tool: 'deleteEverything', args: {} }
      }).success
    ).toBe(false);
  });

  it("parses a dashboard request and rejects another area's context", () => {
    expect(assistantRequestSchema.safeParse(DASHBOARD_REQUEST).success).toBe(true);
    expect(
      assistantRequestSchema.safeParse({ ...DASHBOARD_REQUEST, context: CONTEXT }).success
    ).toBe(false);
    expect(
      assistantRequestSchema.safeParse({ ...REQUEST, context: DASHBOARD_CONTEXT }).success
    ).toBe(false);
  });

  it('takes one to three known metrics for askStats', () => {
    const accepts = (metrics: unknown[]) => askStatsArgsSchema.safeParse({ metrics }).success;

    expect(accepts(['totalCost', 'totalEnergy'])).toBe(true);
    expect(accepts([])).toBe(false);
    expect(accepts(['totalCost', 'totalEnergy', 'sessionCount', 'avgRate'])).toBe(false);
    expect(accepts(['fuelUsed'])).toBe(false);
  });
});
