import { describe, expect, it } from 'vitest';
import { createMessage, toAssistantReply, toHistory } from '../../app/helpers/assistantHelpers';
import type { AnswerCard, ApprovalCard, AssistantMessage } from '../../app/types/assistant-types';
import { assistantRequestSchema } from '../../shared/assistant-tools';

const CARD: ApprovalCard = {
  session: { vehicleId: 'v', locationId: 'l', energyKwh: 30, ratePerKwh: 0.1, chargedAt: 1 },
  rows: [{ label: 'Energy', value: '30.0 kWh', isDefaulted: false }],
  args: { action: 'create', energyKwh: 30 }
};

const CONTEXT = {
  now: '2026-11-28T09:30',
  timeZone: 'UTC',
  vehicles: [],
  locations: [],
  sessions: [],
  hasMoreSessions: false
};

const TOOL_CALL = {
  type: 'tool_call',
  call: { tool: 'proposeSession', args: { action: 'create' } }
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
      { success: true, data: { type: 'error', code: 'rate_limited' } },
      ask
    );
    const disabled = toAssistantReply(
      { success: true, data: { type: 'error', code: 'disabled' } },
      ask
    );

    expect(limited.message?.text).toBe('Too many messages. Try again in a minute.');
    expect(disabled).toEqual({ isDisabled: true });
  });

  it('hands tool calls to the resolver', () => {
    const card = createMessage('assistant', 'Review it', { card: CARD, cardState: 'pending' });

    expect(toAssistantReply({ success: true, data: TOOL_CALL }, ask).message?.text).toBe(
      'How many kWh?'
    );
    expect(toAssistantReply({ success: true, data: TOOL_CALL }, resolvingTo(card)).message).toBe(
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

    expect(history).toEqual([
      { role: 'user', text: 'second' },
      { role: 'assistant', text: 'x'.repeat(2000) }
    ]);
  });

  it('keeps the last exchanges', () => {
    const messages = Array.from({ length: 6 }, (_, i) => [
      createMessage('user', `q${i}`),
      createMessage('assistant', `a${i}`)
    ]).flat();
    const history = toHistory(messages);

    expect(history).toHaveLength(8);
    expect(history[0]).toEqual({ role: 'user', text: 'q2' });
  });

  it('sends a card as its tool call, a tool result with its outcome and defaults, then its text', () => {
    const card: ApprovalCard = {
      ...CARD,
      rows: [
        { label: 'Energy', value: '38.0 kWh', isDefaulted: false },
        { label: 'Gas price', value: '$3.50/gal', isDefaulted: true }
      ],
      args: { action: 'create', energyKwh: 38 }
    };
    const reply = createMessage('assistant', 'Here is what I have.', {
      card,
      cardState: 'pending'
    });

    expect(toHistory([createMessage('user', 'add 38'), reply])).toEqual([
      { role: 'user', text: 'add 38' },
      {
        role: 'assistant',
        toolCallId: reply.id,
        call: { tool: 'proposeSession', args: { action: 'create', energyKwh: 38 } }
      },
      {
        role: 'tool',
        toolCallId: reply.id,
        text: 'The user has not approved it yet. The app filled in Gas price: $3.50/gal.'
      },
      { role: 'assistant', text: 'Here is what I have.' }
    ]);
  });

  it('sends an answer as its stats call, the shown result, then its title', () => {
    const answer = {
      args: { metrics: ['totalCost'], groupBy: 'location' },
      title: 'Total cost by location',
      rows: [{ label: 'Home', value: '$15.00' }],
      scope: 'All'
    } satisfies AnswerCard;
    const reply = createMessage('assistant', answer.title, { answer });

    const history = toHistory([createMessage('user', 'cost by place'), reply]);

    expect(history).toEqual([
      { role: 'user', text: 'cost by place' },
      { role: 'assistant', toolCallId: reply.id, call: { tool: 'askStats', args: answer.args } },
      { role: 'tool', toolCallId: reply.id, text: 'The app showed the answer to the user.' },
      { role: 'assistant', text: 'Total cost by location' }
    ]);
    expect(
      assistantRequestSchema.safeParse({
        area: 'dashboard',
        message: 'and by vehicle?',
        history,
        context: {
          now: '2026-11-28T09:30',
          timeZone: 'UTC',
          filter: { range: 'All', vehicle: null, location: null },
          vehicles: [],
          locations: []
        }
      }).success
    ).toBe(true);
  });

  it('reports what the user did with a card and leaves out defaults when there are none', () => {
    const card: ApprovalCard = {
      ...CARD,
      sessionId: 'abcde123-0000',
      args: { action: 'update', sessionId: 'abcde', energyKwh: 30 }
    };
    const messages = [
      createMessage('user', 'make it 30'),
      createMessage('assistant', 'Here is what I have.', { card, cardState: 'approved' })
    ];

    expect(toHistory(messages)[2]).toMatchObject({
      role: 'tool',
      text: 'The user approved it and it is saved.'
    });
  });

  it('clamps a tool result with long defaults to the schema limit', () => {
    const card: ApprovalCard = {
      ...CARD,
      rows: [{ label: 'Vehicle', value: 'x'.repeat(1500), isDefaulted: true }]
    };
    const messages = [
      createMessage('user', 'add 30'),
      createMessage('assistant', 'Here is what I have.', { card, cardState: 'discarded' })
    ];
    const result = toHistory(messages)[2];

    expect(result.role === 'tool' && result.text).toMatch(
      /^The user discarded it\. The app filled in/
    );
    expect(result.role === 'tool' && result.text.length).toBe(1000);
  });

  it('builds a history the request schema accepts', () => {
    const messages = Array.from({ length: 5 }, (_, i) => [
      createMessage('user', `add ${i}`),
      createMessage('assistant', 'Here is what I have.', { card: CARD, cardState: 'replaced' })
    ]).flat();
    const history = toHistory(messages);
    const request = { area: 'sessions', message: 'hi', history, context: CONTEXT };

    expect(history).toHaveLength(16);
    expect(assistantRequestSchema.safeParse(request).success).toBe(true);
  });
});
