import { describe, expect, it } from 'vitest';
import { createMessage, toAssistantReply, toHistory } from '../../src/helpers/assistantHelpers';
import type { ApprovalCard, AssistantMessage } from '../../src/types/assistant-types';

const CARD: ApprovalCard = {
  action: 'create',
  session: { vehicleId: 'v', locationId: 'l', energyKwh: 30, ratePerKwh: 0.1, chargedAt: 1 },
  rows: [{ label: 'Energy', value: '30.00 kWh', isDefaulted: false }]
};

const PROPOSAL = {
  type: 'proposal',
  tool: 'proposeSession',
  args: { action: 'create' }
} as const;

function resolvingTo(message: AssistantMessage) {
  return () => message;
}

describe('toAssistantReply', () => {
  const ask = resolvingTo(createMessage('assistant', 'How many kWh?'));

  it('shows a reply', () => {
    const reply = toAssistantReply({ success: true, data: { type: 'reply', text: 'Hi' } }, ask);

    expect(reply).toMatchObject({
      message: { role: 'assistant', text: 'Hi' },
      isDisabled: false
    });
  });

  it('shows a notice when the request fails', () => {
    const reply = toAssistantReply({ success: false, error: 'network' }, ask);

    expect(reply.message).toMatchObject({
      role: 'notice',
      text: 'Something went wrong. Try again.'
    });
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

  it('hands proposals to the resolver', () => {
    const card = createMessage('assistant', 'Review it', { card: CARD, cardState: 'pending' });

    expect(toAssistantReply({ success: true, data: PROPOSAL }, ask).message?.text).toBe(
      'How many kWh?'
    );
    expect(toAssistantReply({ success: true, data: PROPOSAL }, resolvingTo(card)).message).toBe(
      card
    );
  });
});

describe('toHistory', () => {
  it('keeps only answered user messages, skips notices and clamps assistant text', () => {
    const messages = [
      createMessage('user', 'first'),
      createMessage('notice', 'Something went wrong. Try again.'),
      createMessage('user', 'second'),
      createMessage('assistant', 'x'.repeat(3000)),
      createMessage('user', 'pending')
    ];
    const history = toHistory(messages);

    expect(history.map((turn) => turn.role)).toEqual(['user', 'assistant']);
    expect(history[0].text).toBe('second');
    expect(history[1].text).toHaveLength(2000);
  });

  it('keeps the last turns', () => {
    const messages = Array.from({ length: 6 }, (_, i) => [
      createMessage('user', `q${i}`),
      createMessage('assistant', `a${i}`)
    ]).flat();
    const history = toHistory(messages);

    expect(history).toHaveLength(8);
    expect(history[0].text).toBe('q2');
  });
});
