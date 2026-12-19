import { describe, expect, it } from 'vitest';
import type { ToolCall } from '../../shared/assistant-tools';
import type { AssistantResponse } from '../../shared/assistant-types';
import type { AssistantRun } from '../../worker/assistant/run-assistant-types';
import { argsMatch, cardTextMentions, cleanReply } from '../../evals/evaluators';

describe('argsMatch', () => {
  it('compares nested objects by key', () => {
    const expected = { scope: { from: 'a', to: 'b' } };

    expect(argsMatch(expected).evaluate(toolCall({ scope: { from: 'a', to: 'b' } }))?.score).toBe(
      1
    );
    expect(argsMatch(expected).evaluate(toolCall({ scope: { from: 'a', to: 'c' } }))?.score).toBe(
      0
    );
  });

  it('matches arrays in any order', () => {
    const result = argsMatch({ metrics: ['a', 'b'] }).evaluate(toolCall({ metrics: ['b', 'a'] }));

    expect(result?.score).toBe(1);
  });

  it('does not let one actual item satisfy a duplicate expected item', () => {
    const result = argsMatch({ metrics: ['a', 'a'] }).evaluate(toolCall({ metrics: ['a', 'b'] }));

    expect(result?.score).toBeLessThan(1);
  });

  it('scores 0 on empty expected args', () => {
    expect(argsMatch({}).evaluate(toolCall({}))).toEqual({
      score: 0,
      reason: 'no expected args'
    });
  });
});

describe('cleanReply', () => {
  it.each(['I will call ProposeSession for that.', '{"energyKwh": 30}'])(
    'fails a tool call written as text: %s',
    (text) => {
      expect(cleanReply().evaluate(reply(text))?.score).toBe(0);
    }
  );

  it('passes plain prose', () => {
    expect(cleanReply().evaluate(reply('Which location was that at?'))?.score).toBe(1);
  });

  it('has nothing to judge on a tool call without a lead-in', () => {
    expect(cleanReply().evaluate(toolCall({}))).toBeUndefined();
  });

  it('fails a lead-in that shows an id', () => {
    expect(cleanReply(['7c1e9']).evaluate(toolCall({}, 'Used 7c1e9 for you.'))?.score).toBe(0);
  });
});

describe('cardTextMentions', () => {
  const evaluator = cardTextMentions(/usual/i);

  it('passes a lead-in that matches', () => {
    expect(evaluator.evaluate(toolCall({}, 'I went with your usual car.'))?.score).toBe(1);
  });

  it('fails a card with no lead-in or one that does not match', () => {
    expect(evaluator.evaluate(toolCall({}))?.score).toBe(0);
    expect(evaluator.evaluate(toolCall({}, 'Here you go.'))?.score).toBe(0);
  });

  it('has nothing to judge on a reply', () => {
    expect(evaluator.evaluate(reply('Which location?'))).toBeUndefined();
  });
});

function run(response: AssistantResponse): AssistantRun {
  return { area: 'sessions', promptVersion: 1, response };
}

function reply(text: string): AssistantRun {
  return run({ type: 'reply', text });
}

// Args are loose here since evaluators compare whatever the model sent
function toolCall(args: Record<string, unknown>, text?: string): AssistantRun {
  return run({ type: 'tool_call', call: { tool: 'proposeSession', args } as ToolCall, text });
}
