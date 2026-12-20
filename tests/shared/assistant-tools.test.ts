import { describe, expect, it } from 'vitest';
import {
  assistantRequestSchema,
  assistantResponseSchema,
  sessionResponseSchema
} from '../../shared/assistant-tools';

const CONTEXT = {
  now: '2026-11-28T09:30',
  dayOfWeek: 'Saturday',
  defaults: {},
  timeZone: 'America/Chicago',
  vehicles: [],
  locations: [],
  sessions: [],
  hasMoreSessions: false
};
const REQUEST = { area: 'sessions', message: 'hi', history: [], context: CONTEXT };
const PROPOSAL = {
  type: 'proposal',
  text: null,
  proposeSession: { type: 'add', session: { energyKwh: 30 } }
};

describe('assistant tools schemas', () => {
  it('drops fields the model invents from a proposed session', () => {
    const reply = {
      ...PROPOSAL,
      proposeSession: { type: 'add', session: { energyKwh: 30, extra: 1 } }
    };

    expect(sessionResponseSchema.parse(reply)).toEqual(PROPOSAL);
  });

  it('allows null text only on a proposal', () => {
    expect(sessionResponseSchema.safeParse(PROPOSAL).success).toBe(true);
    expect(sessionResponseSchema.safeParse({ type: 'answer', text: null }).success).toBe(false);
    expect(sessionResponseSchema.safeParse({ type: 'question', text: '' }).success).toBe(false);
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
      chargedAt: '2026-11-28T09:30',
      dayOfWeek: 'Saturday'
    };
    const sessions = Array.from({ length: 31 }, () => session);

    expect(
      assistantRequestSchema.safeParse({ ...REQUEST, context: { ...CONTEXT, sessions } }).success
    ).toBe(false);
  });

  it('accepts user and reply turns and rejects malformed ones', () => {
    const accepts = (history: unknown[]) =>
      assistantRequestSchema.safeParse({ ...REQUEST, history }).success;

    expect(
      accepts([
        { role: 'user', text: 'add 30' },
        { role: 'assistant', reply: PROPOSAL },
        { role: 'user', text: '[The user approved it and it is saved.]' }
      ])
    ).toBe(true);
    expect(accepts([{ role: 'assistant', text: 'Here is what I have.' }])).toBe(false);
    expect(accepts([{ role: 'assistant', reply: PROPOSAL, text: 'both' }])).toBe(false);
    expect(accepts([{ role: 'tool', toolCallId: 'a1', text: 'x' }])).toBe(false);
    expect(accepts(Array.from({ length: 13 }, () => ({ role: 'user', text: 'x' })))).toBe(false);
  });

  it('parses each response type and rejects a malformed proposal', () => {
    const final = { type: 'final', reply: PROPOSAL };

    expect(assistantResponseSchema.safeParse(final).success).toBe(true);
    expect(
      assistantResponseSchema.safeParse({ type: 'final', reply: { type: 'answer', text: 'ok' } })
        .success
    ).toBe(true);
    expect(
      assistantResponseSchema.safeParse({ type: 'error', code: 'disabled', message: 'off' }).success
    ).toBe(true);
    expect(
      assistantResponseSchema.safeParse({
        ...final,
        reply: { ...PROPOSAL, proposeSession: { type: 'delete' } }
      }).success
    ).toBe(false);
    expect(
      assistantResponseSchema.safeParse({
        type: 'tool_call',
        call: { tool: 'proposeSession', args: { action: 'create' } }
      }).success
    ).toBe(false);
  });
});
