import { describe, expect, it } from 'vitest';
import type { ProposeSession } from '../../shared/assistant-tools';
import type { AssistantResponse } from '../../shared/assistant-types';
import type { AssistantRun } from '../../worker/assistant/run-assistant-types';
import { argsMatch, cleanReply, isProposal, isQuestion } from '../../evals/evaluators';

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

function run(response: AssistantResponse): AssistantRun {
  return { area: 'sessions', promptVersion: 1, response };
}

function answer(text: string): AssistantRun {
  return run({ type: 'final', reply: { type: 'answer', text } });
}

// Fields are loose here since evaluators compare whatever the model sent
function proposal(session: Record<string, unknown>, text: string | null = null): AssistantRun {
  const proposeSession = { type: 'add', session } as ProposeSession;

  return run({ type: 'final', reply: { type: 'proposal', text, proposeSession } });
}
