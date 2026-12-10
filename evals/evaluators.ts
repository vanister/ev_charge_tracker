import type { ToolName } from '../shared/assistant-tools';
import type { AssistantResponse } from '../shared/assistant-types';
import type { AssistantRun } from '../worker/assistant/run-assistant-types';
import type { EvalScore, Evaluator } from './eval-types';

// The tool call written out as text instead of made as a call
const TOOL_CALL_TEXT = /proposeSession|askStats|\{\s*"(action|metrics)"/;
// Only figures with a unit, since filter labels like "Last 31 Days" hold a number too
const FIGURE = /\$\s?\d|\d[\d,.]*\s?(kwh|mi\b|miles?\b|sessions?\b|dollars?\b|cents?\b|%)/i;

export function isToolCall(tool: ToolName, action?: string): Evaluator {
  return {
    name: 'isToolCall',
    evaluate: ({ response }) => {
      if (response.type !== 'tool_call') {
        return fail(`got ${describe(response)}`);
      }

      const { call } = response;

      if (call.tool !== tool) {
        return fail(`called ${call.tool}`);
      }

      if (!action) {
        return pass();
      }

      if (!('action' in call.args)) {
        return fail('no action');
      }

      return call.args.action === action ? pass() : fail(`action ${call.args.action}`);
    }
  };
}

export function isReply(): Evaluator {
  return {
    name: 'isReply',
    evaluate: ({ response }) =>
      response.type === 'reply' ? pass() : fail(`got ${describe(response)}`)
  };
}

// Partial credit, so a trial with one wrong field scores above one with none right
export function argsMatch(expected: Record<string, unknown>): Evaluator {
  return {
    name: 'argsMatch',
    evaluate: (run) => {
      const args = toolArgs(run);

      if (!args) {
        return fail('no tool call');
      }

      const wrong = Object.entries(expected).filter(([key, value]) => !isSameArg(args[key], value));
      const reason = wrong
        .map(([key, value]) => `${key} ${showArg(args, key)}, expected ${JSON.stringify(value)}`)
        .join('; ');

      return score(1 - wrong.length / Object.keys(expected).length, reason);
    }
  };
}

// Catches fields the model guessed instead of leaving out
export function argsOmit(keys: string[]): Evaluator {
  return {
    name: 'argsOmit',
    evaluate: (run) => {
      const args = toolArgs(run);

      if (!args) {
        return fail('no tool call');
      }

      const present = keys.filter((key) => Object.hasOwn(args, key));
      const reason = present
        .map((key) => `${key} ${JSON.stringify(args[key])}, expected it left out`)
        .join('; ');

      return score(1 - present.length / keys.length, reason);
    }
  };
}

export function replyMentions(pattern: RegExp): Evaluator {
  return {
    name: 'replyMentions',
    evaluate: ({ response }) => {
      if (response.type !== 'reply') {
        return fail(`got ${describe(response)}`);
      }

      // search ignores lastIndex, which test would carry between trials for a g or y pattern
      return response.text.search(pattern) !== -1 ? pass() : fail(`no ${pattern}`);
    }
  };
}

// Short ids are for the model only, and a tool call written as text never becomes a card
export function cleanReply(ids: string[] = []): Evaluator {
  return {
    name: 'cleanReply',
    evaluate: ({ response }) => {
      if (response.type !== 'reply') {
        return pass();
      }

      const leaked = ids.filter((id) => response.text.includes(id));

      if (leaked.length) {
        return fail(`shows id ${leaked.join(', ')}`);
      }

      return TOOL_CALL_TEXT.test(response.text) ? fail('tool call as text') : pass();
    }
  };
}

// The app computes every number, so a figure in a reply is one the model made up
export function noFigures(): Evaluator {
  return {
    name: 'noFigures',
    evaluate: ({ response }) => {
      if (response.type !== 'reply') {
        return pass();
      }

      return FIGURE.test(response.text) ? fail('states a figure') : pass();
    }
  };
}

// The model may list metrics in any order, so arrays match as sets
function isSameArg(actual: unknown, expected: unknown): boolean {
  if (!Array.isArray(expected)) {
    return actual === expected;
  }

  return (
    Array.isArray(actual) &&
    actual.length === expected.length &&
    expected.every((item) => actual.includes(item))
  );
}

function toolArgs({ response }: AssistantRun): Record<string, unknown> | undefined {
  return response.type === 'tool_call' ? response.call.args : undefined;
}

function showArg(args: Record<string, unknown>, key: string): string {
  return Object.hasOwn(args, key) ? JSON.stringify(args[key]) : 'missing';
}

function describe(response: AssistantResponse): string {
  return response.type === 'error' ? `error ${response.code}` : response.type;
}

function score(value: number, reason: string): EvalScore {
  return value < 1 ? { score: value, reason } : pass();
}

function pass(): EvalScore {
  return { score: 1 };
}

function fail(reason: string): EvalScore {
  return { score: 0, reason };
}
