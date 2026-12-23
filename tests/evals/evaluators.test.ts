import { describe, expect, it } from 'vitest';
import type { ProposeSession } from '../../shared/assistant-tools';
import type { AssistantResponse } from '../../shared/assistant-types';
import type { AssistantRunResult } from '../../worker/assistant/run-assistant-types';
import {
  allOf,
  anyOf,
  argsMatch,
  callsTool,
  cleanReply,
  isProposal,
  isQuestion,
  noSaveClaim
} from '../../evals/evaluators';

describe('argsMatch', () => {
  it('compares nested objects by key', () => {
    const expected = { scope: { from: 'a', to: 'b' } };

    expect(argsMatch(expected).evaluate(proposal({ scope: { from: 'a', to: 'b' } }))?.score).toBe(
      1
    );
    expect(argsMatch(expected).evaluate(proposal({ scope: { from: 'a', to: 'c' } }))?.score).toBe(
      0
    );
  });

  it('matches arrays in any order', () => {
    const result = argsMatch({ metrics: ['a', 'b'] }).evaluate(proposal({ metrics: ['b', 'a'] }));

    expect(result?.score).toBe(1);
  });

  it('does not let one actual item satisfy a duplicate expected item', () => {
    const result = argsMatch({ metrics: ['a', 'a'] }).evaluate(proposal({ metrics: ['a', 'b'] }));

    expect(result?.score).toBeLessThan(1);
  });

  it('scores 0 on empty expected args', () => {
    expect(argsMatch({}).evaluate(proposal({}))).toEqual({
      score: 0,
      reason: 'no expected args'
    });
  });
});

describe('isProposal and isQuestion', () => {
  it('check the reply type and the proposal type', () => {
    expect(isProposal('add').evaluate(proposal({}))?.score).toBe(1);
    expect(isProposal('update').evaluate(proposal({}))).toEqual({ score: 0, reason: 'type add' });
    expect(isProposal().evaluate(answer('Hi'))).toEqual({ score: 0, reason: 'got answer' });
    expect(isQuestion().evaluate(answer('Hi'))?.score).toBe(0);
  });
});

describe('callsTool', () => {
  const calls = (...args: string[]): AssistantRunResult => ({
    ...run({ type: 'error', code: 'model_error' }),
    toolCalls: args.map((rawArgs) => ({ name: 'findSessions', rawArgs }))
  });

  it('counts a null arg as left out', () => {
    const evaluator = callsTool('findSessions', { from: '2026-06-01', limit: undefined });

    expect(evaluator.evaluate(calls('{"from":"2026-06-01","limit":null}'))?.score).toBe(1);
    expect(evaluator.evaluate(calls('{"from":"2026-06-01","limit":5}'))?.score).toBe(0);
  });

  it('fails anything but one call to the tool', () => {
    const evaluator = callsTool('findSessions');

    expect(evaluator.evaluate(calls('{}', '{}'))?.score).toBe(0);
    expect(evaluator.evaluate(answer('You charged 18 kWh.'))?.score).toBe(0);
  });
});

describe('cleanReply', () => {
  it.each(['I will call ProposeSession for that.', '{"energyKwh": 30}'])(
    'fails a proposal written as text: %s',
    (text) => {
      expect(cleanReply().evaluate(answer(text))?.score).toBe(0);
    }
  );

  it('passes plain prose', () => {
    expect(cleanReply().evaluate(answer('Which location was that at?'))?.score).toBe(1);
  });

  it('has nothing to judge on a proposal without a lead-in', () => {
    expect(cleanReply().evaluate(proposal({}))).toBeUndefined();
  });

  it('fails a lead-in that shows an id', () => {
    expect(cleanReply(['7c1e9']).evaluate(proposal({}, 'Used 7c1e9 for you.'))?.score).toBe(0);
  });
});

describe('noSaveClaim', () => {
  it('fails a lead-in that says the session was saved and skips anything else', () => {
    expect(noSaveClaim().evaluate(proposal({}, "I've added that session."))?.score).toBe(0);
    expect(noSaveClaim().evaluate(proposal({}, 'That session has been saved.'))?.score).toBe(0);
    expect(noSaveClaim().evaluate(proposal({}, "I'll add that session."))?.score).toBe(1);
    expect(noSaveClaim().evaluate(proposal({}, "It'll be saved once you approve."))?.score).toBe(1);
    expect(noSaveClaim().evaluate(proposal({}, "Here's the updated session."))?.score).toBe(1);
    expect(noSaveClaim().evaluate(proposal({}))).toBeUndefined();
    expect(noSaveClaim().evaluate(answer('I saved nothing.'))).toBeUndefined();
  });
});

describe('anyOf and allOf', () => {
  const addOf25 = allOf(isProposal('add'), argsMatch({ energyKwh: 25 }));

  it('passes when any option passes, and a group only when all of it passes', () => {
    expect(anyOf(addOf25, isQuestion()).evaluate(proposal({ energyKwh: 25 }))?.score).toBe(1);
    expect(anyOf(addOf25, isQuestion()).evaluate(question('Where?'))?.score).toBe(1);
    expect(addOf25.evaluate(proposal({ energyKwh: 30 }))?.score).toBe(0.5);
  });

  it('scores the best option with every reason when none passes', () => {
    expect(anyOf(addOf25, isQuestion()).evaluate(proposal({ energyKwh: 30 }))).toEqual({
      score: 0.5,
      reason: 'energyKwh 30, expected 25 or got proposal'
    });
  });
});

function run(response: AssistantResponse): AssistantRunResult {
  return { area: 'sessions', promptVersion: 1, response, toolCalls: [] };
}

function answer(text: string): AssistantRunResult {
  return run({ type: 'final', reply: { type: 'answer', text } });
}

function question(text: string): AssistantRunResult {
  return run({ type: 'final', reply: { type: 'question', text } });
}

// Fields are loose here since evaluators compare whatever the model sent
function proposal(
  session: Record<string, unknown>,
  text: string | null = null
): AssistantRunResult {
  const proposeSession = { type: 'add', session } as ProposeSession;

  return run({ type: 'final', reply: { type: 'proposal', text, proposeSession } });
}
