import { describe, expect, it } from 'vitest';
import type { Turn } from '../../shared/assistant-contracts';
import {
  appendExchange,
  getApprovalRows,
  toAssistantReply
} from '../../src/helpers/assistantHelpers';
import type { ApprovalCard, ProposalOutcome } from '../../src/types/assistant-types';

const CARD: ApprovalCard = {
  action: 'create',
  session: { vehicleId: 'v', locationId: 'l', energyKwh: 30, ratePerKwh: 0.1, chargedAt: 1 },
  display: {
    vehicleId: 'Mach-E',
    locationId: 'Home',
    energyKwh: '30.00 kWh',
    ratePerKwh: '$0.100/kWh',
    chargedAt: 'Nov 27'
  },
  defaulted: ['ratePerKwh']
};

const PROPOSAL = {
  type: 'proposal',
  area: 'sessions',
  tool: 'proposeSession',
  args: { action: 'create' }
} as const;

function resolvingTo(outcome: ProposalOutcome) {
  return () => outcome;
}

describe('toAssistantReply', () => {
  const ask = resolvingTo({ kind: 'message', text: 'How many kWh?' });

  it('shows a reply and remembers it', () => {
    const reply = toAssistantReply({ success: true, data: { type: 'reply', text: 'Hi' } }, ask);

    expect(reply).toMatchObject({
      message: { role: 'assistant', text: 'Hi' },
      assistantTurn: 'Hi',
      isDisabled: false
    });
  });

  it('shows a notice and remembers nothing when the request fails', () => {
    const reply = toAssistantReply({ success: false, error: 'network' }, ask);

    expect(reply.message).toMatchObject({
      role: 'notice',
      text: 'Something went wrong. Try again.'
    });
    expect(reply.assistantTurn).toBeUndefined();
  });

  it('maps error codes to notices and disables quietly', () => {
    const limited = toAssistantReply(
      { success: true, data: { type: 'error', code: 'rate_limited', message: '' } },
      ask
    );
    const disabled = toAssistantReply(
      { success: true, data: { type: 'error', code: 'disabled', message: '' } },
      ask
    );

    expect(limited.message?.text).toBe('Too many messages. Try again in a minute.');
    expect(disabled).toEqual({ isDisabled: true });
  });

  it('resolves proposals into a question or a pending card', () => {
    const question = toAssistantReply({ success: true, data: PROPOSAL }, ask);
    const approval = toAssistantReply(
      { success: true, data: PROPOSAL },
      resolvingTo({ kind: 'card', card: CARD })
    );

    expect(question).toMatchObject({
      message: { text: 'How many kWh?' },
      assistantTurn: 'How many kWh?'
    });
    expect(approval.message).toMatchObject({ card: CARD, cardState: 'pending' });
  });
});

describe('appendExchange', () => {
  it('adds both turns, clamps assistant text and keeps the last turns', () => {
    const history: Turn[] = Array.from({ length: 8 }, (_, i) => ({ role: 'user', text: `${i}` }));
    const next = appendExchange(history, 'question', 'x'.repeat(3000));

    expect(next).toHaveLength(8);
    expect(next.at(-2)).toEqual({ role: 'user', text: 'question' });
    expect(next.at(-1)?.text).toHaveLength(2000);
  });
});

describe('getApprovalRows', () => {
  it('lists the displayed fields in order and marks defaults', () => {
    expect(getApprovalRows(CARD).map((row) => [row.label, row.isDefaulted])).toEqual([
      ['Vehicle', false],
      ['Location', false],
      ['Energy', false],
      ['Rate', true],
      ['When', false]
    ]);
  });
});
