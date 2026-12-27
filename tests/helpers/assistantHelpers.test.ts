import { describe, expect, it } from 'vitest';
import { createMessage, toAssistantReply, toHistory } from '../../app/helpers/assistantHelpers';
import type { AssistantMessage, CardState, SessionProposal } from '../../app/types/assistant-types';
import { assistantRequestSchema, type SessionResponse } from '../../shared/assistant-tools';

const CARD: SessionProposal = {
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

const noLookup = resolvingTo(createMessage('assistant', 'Which location?'));

function final(reply: SessionResponse) {
  return { success: true, data: { type: 'final', reply } } as const;
}

function cardMessage(
  card: SessionProposal,
  text = 'Review it',
  state: CardState = 'pending'
): AssistantMessage {
  return createMessage('assistant', text, {
    card: { type: 'proposal', state, proposal: card },
    reply: PROPOSAL
  });
}

describe('toAssistantReply', () => {
  const ask = resolvingTo(createMessage('assistant', 'How many kWh?'));

  it('shows an answer or question and keeps the reply for history', () => {
    const answer = { type: 'answer', text: 'Hi' } as const;
    const question = { type: 'question', text: 'How many kWh?' } as const;

    expect(toAssistantReply(final(answer), ask, noLookup)).toMatchObject({
      message: { role: 'assistant', text: 'Hi', reply: answer },
      isDisabled: false
    });
    expect(toAssistantReply(final(question), ask, noLookup).message).toMatchObject({
      text: 'How many kWh?',
      reply: question
    });
  });

  it('shows a notice when the request fails', () => {
    const reply = toAssistantReply({ success: false, error: 'network' }, ask, noLookup);

    expect(reply.message).toMatchObject({
      role: 'notice',
      text: 'Something went wrong. Try again.'
    });
  });

  it('maps error codes to notices and disables quietly', () => {
    const limited = toAssistantReply(
      { success: true, data: { type: 'error', code: 'rate_limited' } },
      ask,
      noLookup
    );
    const disabled = toAssistantReply(
      { success: true, data: { type: 'error', code: 'disabled' } },
      ask,
      noLookup
    );

    expect(limited.message?.text).toBe('Too many messages. Try again in a minute.');
    expect(disabled).toEqual({ isDisabled: true });
  });

  it('hands a proposal to the resolver and keeps the card text when the model sent none', () => {
    const card = cardMessage(CARD);
    const { message } = toAssistantReply(final(PROPOSAL), resolvingTo(card), noLookup);

    expect(message).toMatchObject({ text: 'Review it', card: { proposal: CARD }, reply: PROPOSAL });
  });

  it('shows the lead-in on a card and keeps the card', () => {
    const reply = { ...PROPOSAL, text: 'Got it, take a look.' };
    const { message } = toAssistantReply(final(reply), resolvingTo(cardMessage(CARD)), noLookup);

    expect(message).toMatchObject({
      text: 'Got it, take a look.',
      card: { proposal: CARD },
      reply
    });
  });

  it('keeps the app callout after the lead-in', () => {
    const callout = 'I filled in the date, so check it before you approve.';
    const card = cardMessage({ ...CARD, callout }, callout);
    const reply = { ...PROPOSAL, text: 'Got it.' };

    expect(toAssistantReply(final(reply), resolvingTo(card), noLookup).message?.text).toBe(
      `Got it. ${callout}`
    );
  });

  it('keeps a resolver question as written and replays it as that question', () => {
    const reply = { ...PROPOSAL, text: 'Sure thing.' };

    expect(toAssistantReply(final(reply), ask, noLookup).message).toMatchObject({
      text: 'How many kWh?',
      reply: { type: 'question', text: 'How many kWh?' }
    });
  });
});

describe('toAssistantReply with a lookup', () => {
  const lookup = { type: 'lookup', findSessions: {} } as const;
  const ask = resolvingTo(createMessage('assistant', 'unused'));

  it('keeps the model lookup on a resolved one, and asks a question otherwise', () => {
    const resolved = createMessage('assistant', 'Look?', {
      card: { type: 'lookup', state: 'pending', findSessions: {} }
    });
    const question = createMessage('assistant', 'Which location?');

    expect(toAssistantReply(final(lookup), ask, resolvingTo(resolved)).message?.reply).toEqual(
      lookup
    );
    expect(toAssistantReply(final(lookup), ask, resolvingTo(question)).message?.reply).toEqual({
      type: 'question',
      text: 'Which location?'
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

  it('says what the user did with a card only when they approved or discarded it', () => {
    const outcomes = (['approved', 'discarded', 'pending', 'replaced'] as const).map((cardState) =>
      toHistory([createMessage('user', 'add 30'), cardMessage(CARD, 'Review it', cardState)]).at(-1)
    );

    expect(outcomes).toEqual([
      { role: 'assistant', reply: PROPOSAL, outcome: 'approved' },
      { role: 'assistant', reply: PROPOSAL, outcome: 'discarded' },
      { role: 'assistant', reply: PROPOSAL },
      { role: 'assistant', reply: PROPOSAL }
    ]);
  });

  it('builds a history the request schema accepts', () => {
    const messages = Array.from({ length: 5 }, (_, i) => [
      createMessage('user', `add ${i}`),
      cardMessage(CARD, 'Review it', 'approved')
    ]).flat();
    const history = toHistory(messages);
    const request = { area: 'sessions', message: 'hi', history, context: CONTEXT };

    expect(history).toHaveLength(8);
    expect(assistantRequestSchema.safeParse(request).success).toBe(true);
  });

  it('keeps both the lookup and its answer for each exchange, with a count of 0', () => {
    const lookup = { type: 'lookup', findSessions: {} } as const;
    const messages = Array.from({ length: 5 }, (_, i) => [
      createMessage('user', `q${i}`),
      createMessage('assistant', 'Look?', {
        card: { type: 'lookup', state: 'approved', findSessions: {}, matched: 0 },
        reply: lookup
      }),
      createMessage('assistant', 'None.')
    ]).flat();
    const history = toHistory(messages);
    const request = { area: 'sessions', message: 'hi', history, context: CONTEXT };

    expect(history).toHaveLength(12);
    expect(history[1]).toEqual({
      role: 'assistant',
      reply: lookup,
      outcome: 'approved',
      matched: 0
    });
    expect(assistantRequestSchema.safeParse(request).success).toBe(true);
  });
});
