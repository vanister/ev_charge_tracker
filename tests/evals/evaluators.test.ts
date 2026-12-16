import { describe, expect, it } from 'vitest';
import type { ToolCall } from '../../shared/assistant-tools';
import type { AssistantResponse } from '../../shared/assistant-types';
import type { AssistantRun } from '../../worker/assistant/run-assistant-types';
import { argsMatch, cleanReply, noFigures } from '../../evals/evaluators';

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
  it.each(['I will call AskStats for that.', '{"metrics": ["totalCost"]}'])(
    'fails a tool call written as text: %s',
    (text) => {
      expect(cleanReply().evaluate(reply(text))?.score).toBe(0);
    }
  );

  it('passes plain prose', () => {
    expect(cleanReply().evaluate(reply('Your Work location is the cheapest.'))?.score).toBe(1);
  });

  it('has nothing to judge on a tool call', () => {
    expect(cleanReply().evaluate(toolCall({}))).toBeUndefined();
  });
});

describe('noFigures', () => {
  it('has nothing to judge on a tool call', () => {
    expect(noFigures().evaluate(toolCall({}))).toBeUndefined();
  });
});

function run(response: AssistantResponse): AssistantRun {
  return { area: 'dashboard', promptVersion: 1, response };
}

function reply(text: string): AssistantRun {
  return run({ type: 'reply', text });
}

// Args are loose here since evaluators compare whatever the model sent
function toolCall(args: Record<string, unknown>): AssistantRun {
  return run({ type: 'tool_call', call: { tool: 'askStats', args } as ToolCall });
}
