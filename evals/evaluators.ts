import { toolCallSchema } from '../shared/assistant-tools';
import type { ToolName } from '../shared/assistant-tools';
import type { AssistantResponse } from '../shared/assistant-types';
import type { AssistantRun } from '../worker/assistant/run-assistant-types';
import type { EvalScore, Evaluator } from './eval-types';

const TOOL_NAMES = toolCallSchema.options.map((option) => option.shape.tool.value);
// The tool call written out as text instead of made as a call. Names come from the schema so a new
// tool is covered, and any JSON object shape counts
const TOOL_CALL_TEXT = new RegExp(`${TOOL_NAMES.join('|')}|\\{\\s*"\\w+"\\s*:`, 'i');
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
      const entries = Object.entries(expected);

      if (!entries.length) {
        return fail('no expected args');
      }

      const args = toolArgs(run);

      if (!args) {
        return fail('no tool call');
      }

      const wrong = entries.filter(([key, value]) => !isDeepEqual(args[key], value));
      const reason = wrong
        .map(([key, value]) => `${key} ${showArg(args, key)}, expected ${JSON.stringify(value)}`)
        .join('; ');

      return score(1 - wrong.length / entries.length, reason);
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
      const text = spokenText(response);

      if (!text) {
        return undefined;
      }

      const leaked = ids.filter((id) => text.includes(id));

      if (leaked.length) {
        return fail(`shows id ${leaked.join(', ')}`);
      }

      return TOOL_CALL_TEXT.test(text) ? fail('tool call as text') : pass();
    }
  };
}

// The app computes every number, so a figure in a reply is one the model made up
export function noFigures(): Evaluator {
  return {
    name: 'noFigures',
    evaluate: ({ response }) => {
      const text = spokenText(response);

      if (!text) {
        return undefined;
      }

      return FIGURE.test(text) ? fail('states a figure') : pass();
    }
  };
}

// Arrays match as multisets at any depth, since the model may list items in any order
function isDeepEqual(actual: unknown, expected: unknown): boolean {
  if (Array.isArray(expected)) {
    return (
      Array.isArray(actual) && actual.length === expected.length && hasSameItems(actual, expected)
    );
  }

  if (isRecord(expected)) {
    return (
      isRecord(actual) &&
      Object.keys(actual).length === Object.keys(expected).length &&
      Object.entries(expected).every(
        ([key, value]) => Object.hasOwn(actual, key) && isDeepEqual(actual[key], value)
      )
    );
  }

  return actual === expected;
}

// Each expected item uses up a different actual item, so [a, a] never matches [a, b]
function hasSameItems(actual: unknown[], expected: unknown[]): boolean {
  const left = expected.reduce<unknown[] | undefined>((remaining, item) => {
    const index = remaining?.findIndex((candidate) => isDeepEqual(candidate, item)) ?? -1;

    return index === -1 ? undefined : remaining?.toSpliced(index, 1);
  }, actual);

  return !!left;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// The lead-in on a tool call joins here once the Natural replies change adds it
function spokenText(response: AssistantResponse): string | undefined {
  return response.type === 'reply' ? response.text : undefined;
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
