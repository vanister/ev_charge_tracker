import { describe, expect, it } from 'vitest';
import { createMessage, toAssistantReply, toHistory } from '../../app/helpers/assistantHelpers';
import type { ApprovalCard, AssistantMessage } from '../../app/types/assistant-types';
import { assistantRequestSchema, type SessionResponse } from '../../shared/assistant-tools';

const CARD: ApprovalCard = {
  session: { vehicleId: 'v', locationId: 'l', energyKwh: 30, ratePerKwh: 0.1, chargedAt: 1 },
  rows: [{ label: 'Energy', value: '30.0 kWh', isDefaulted: false }]
};

const CONTEXT = {
  now: '2026-11-28T09:30',
  dayOfWeek: 'Saturday',
  defaults: {},
  timeZone: 'UTC',
  vehicles: [],
  locations: [],
  sessions: [],
  hasMoreSessions: false
};

const PROPOSAL = {
  type: 'proposal',
  text: null,
  proposeSession: { type: 'add', session: { energyKwh: 30 } }
} as const;

function resolvingTo(message: AssistantMessage) {
  return () => message;
}

function final(reply: SessionResponse) {
  return { success: true, data: { type: 'final', reply } } as const;
}

function cardMessage(card: ApprovalCard, text = 'Review it'): AssistantMessage {
  return createMessage('assistant', text, { card, cardState: 'pending', reply: PROPOSAL });
}

describe('toAssistantReply', () => {
  const ask = resolvingTo(createMessage('assistant', 'How many kWh?'));

  it('shows an answer or question and keeps the reply for history', () => {
    const answer = { type: 'answer', text: 'Hi' } as const;
    const question = { type: 'question', text: 'How many kWh?' } as const;

    expect(toAssistantReply(final(answer), ask)).toMatchObject({
      message: { role: 'assistant', text: 'Hi', reply: answer },
      isDisabled: false
    });
    expect(toAssistantReply(final(question), ask).message).toMatchObject({
      text: 'How many kWh?',
      reply: question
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

  it('hands a proposal to the resolver and keeps the card text when the model sent none', () => {
    const card = cardMessage(CARD);
    const { message } = toAssistantReply(final(PROPOSAL), resolvingTo(card));

    expect(message).toMatchObject({ text: 'Review it', card: CARD, reply: PROPOSAL });
  });

  it('shows the lead-in on a card and keeps the card', () => {
    const reply = { ...PROPOSAL, text: 'Got it, take a look.' };
    const { message } = toAssistantReply(final(reply), resolvingTo(cardMessage(CARD)));

    expect(message).toMatchObject({ text: 'Got it, take a look.', card: CARD, reply });
  });

  it('keeps the app callout after the lead-in', () => {
    const callout = 'I filled in the date, so check it before you approve.';
    const card = cardMessage({ ...CARD, callout }, callout);
    const reply = { ...PROPOSAL, text: 'Got it.' };

    expect(toAssistantReply(final(reply), resolvingTo(card)).message?.text).toBe(
      `Got it. ${callout}`
    );
  });

  it('keeps a resolver question as written and replays it as that question', () => {
    const reply = { ...PROPOSAL, text: 'Sure thing.' };

    expect(toAssistantReply(final(reply), ask).message).toMatchObject({
      text: 'How many kWh?',
      reply: { type: 'question', text: 'How many kWh?' }
    });
  });
});

describe('toHistory', () => {
  it('keeps only answered user messages, skips notices and clamps text without a reply', () => {
    const messages = [
      createMessage('user', 'first'),
      createMessage('notice', 'Something went wrong. Try again.'),
      createMessage('user', 'second'),
      createMessage('assistant', 'x'.repeat(3000)),
      createMessage('user', 'pending')
    ];

    expect(toHistory(messages)).toEqual([
      { role: 'user', text: 'second' },
      { role: 'assistant', reply: { type: 'answer', text: 'x'.repeat(2000) } }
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

  it('notes that a pending card is not approved yet, so a revision is not sent as an update', () => {
    const messages = [createMessage('user', 'add 30'), cardMessage(CARD)];

    expect(toHistory(messages)).toEqual([
      { role: 'user', text: 'add 30' },
      { role: 'assistant', reply: PROPOSAL },
      { role: 'user', text: '[The user has not approved it yet.]' }
    ]);
  });

  it('adds a note on what the user did with a card and the defaults the app filled in', () => {
    const card: ApprovalCard = {
      ...CARD,
      rows: [
        { label: 'Energy', value: '38.0 kWh', isDefaulted: false },
        { label: 'Gas price', value: '$3.50/gal', isDefaulted: true }
      ]
    };
    const messages = [
      createMessage('user', 'add 38'),
      { ...cardMessage(card), cardState: 'approved' as const }
    ];

    expect(toHistory(messages)).toEqual([
      { role: 'user', text: 'add 38' },
      { role: 'assistant', reply: PROPOSAL },
      {
        role: 'user',
        text: '[The user approved it and it is saved. The app filled in Gas price: $3.50/gal.]'
      }
    ]);
  });

  it('clamps a note with long defaults to the message limit, brackets included', () => {
    const card: ApprovalCard = {
      ...CARD,
      rows: [{ label: 'Vehicle', value: 'x'.repeat(1500), isDefaulted: true }]
    };
    const messages = [
      createMessage('user', 'add 30'),
      { ...cardMessage(card), cardState: 'discarded' as const }
    ];
    const note = toHistory(messages)[2];

    expect(note.role === 'user' && note.text).toMatch(
      /^\[The user discarded it\. The app filled in Vehicle: x+\]$/
    );
    expect(note.role === 'user' && note.text.length).toBe(500);
  });

  it('builds a history the request schema accepts', () => {
    const messages = Array.from({ length: 5 }, (_, i) => [
      createMessage('user', `add ${i}`),
      { ...cardMessage(CARD), cardState: 'replaced' as const }
    ]).flat();
    const history = toHistory(messages);
    const request = { area: 'sessions', message: 'hi', history, context: CONTEXT };

    expect(history).toHaveLength(12);
    expect(assistantRequestSchema.safeParse(request).success).toBe(true);
  });
});
