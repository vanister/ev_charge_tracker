import type { ProposeSession, SessionResponse } from '../shared/assistant-tools';
import type { AssistantResponse } from '../shared/assistant-types';
import { parseJson } from '../worker/assistant/jsonUtils';
import type { AssistantRunResult } from '../worker/assistant/run-assistant-types';
import type { EvalScore, Evaluator } from './eval-types';

// The proposal or any JSON object written into the text, where it never becomes a card
const JSON_TEXT = /proposeSession|\{\s*"\w+"\s*:/i;
// Claims that a card the user has not approved yet is already saved, so "It'll be saved once you
// approve" and "Here's the updated session" still pass
const SAVE_CLAIM =
  /\b(?:I've|I have|has been|have been|was|were|is now)\s+(?:\w+\s+)?(?:added|saved|logged|recorded|updated|changed)\b/i;

export function isProposal(type?: ProposeSession['type']): Evaluator {
  const evaluator: Evaluator = {
    name: 'isProposal',
    evaluate: ({ response }) => {
      const reply = finalReply(response);

      if (reply?.type !== 'proposal') {
        return fail(`got ${describe(response)}`);
      }

      if (!type) {
        return pass();
      }

      const actual = reply.proposeSession.type;

      const evalScore = actual === type ? pass() : fail(`type ${actual}`);

      return evalScore;
    }
  };

  return evaluator;
}

export function isAnswer(): Evaluator {
  const evaluator = isReplyType('answer');

  return evaluator;
}

export function isQuestion(): Evaluator {
  const evaluator = isReplyType('question');

  return evaluator;
}

// Partial credit, so a trial with one wrong field scores above one with none right
export function argsMatch(expected: Record<string, unknown>): Evaluator {
  const evaluator: Evaluator = {
    name: 'argsMatch',
    evaluate: (run) => {
      const entries = Object.entries(expected);

      if (!entries.length) {
        return fail('no expected args');
      }

      const args = proposedSession(run);

      if (!args) {
        return fail('no proposal');
      }

      const wrong = entries.filter(([key, value]) => !isDeepEqual(args[key], value));
      const reason = wrong
        .map(([key, value]) => `${key} ${showArg(args, key)}, expected ${JSON.stringify(value)}`)
        .join('; ');

      const evalScore = score(1 - wrong.length / entries.length, reason);

      return evalScore;
    }
  };

  return evaluator;
}

// Catches fields the model guessed instead of leaving out
export function argsOmit(keys: string[]): Evaluator {
  const evaluator: Evaluator = {
    name: 'argsOmit',
    evaluate: (run) => {
      const args = proposedSession(run);

      if (!args) {
        return fail('no proposal');
      }

      const present = keys.filter((key) => Object.hasOwn(args, key));
      const reason = present
        .map((key) => `${key} ${JSON.stringify(args[key])}, expected it left out`)
        .join('; ');

      const evalScore = score(1 - present.length / keys.length, reason);

      return evalScore;
    }
  };

  return evaluator;
}

// For a tool that is not a reply, such as a lookup. An expected undefined means the arg must be left
// out, and a null counts as left out, since the model often sends one
export function callsTool(name: string, expected: Record<string, unknown> = {}): Evaluator {
  const evaluator: Evaluator = {
    name: 'callsTool',
    evaluate: ({ response, toolCalls }) => {
      const [call, ...otherCalls] = toolCalls;

      if (!call || otherCalls.length || call.name !== name) {
        const called = toolCalls.map((toolCall) => toolCall.name).join(', ');

        return fail(`called ${called || `nothing, got ${describe(response)}`}`);
      }

      const args = parseJson(call.rawArgs);

      if (!args.success || !isRecord(args.data)) {
        return fail(`bad args ${call.rawArgs}`);
      }

      const { data } = args;
      const wrong = Object.entries(expected).filter(
        ([key, value]) => !isDeepEqual(data[key] ?? undefined, value)
      );
      const reason = wrong
        .map(([key, value]) => `${key} ${showArg(data, key)}, expected ${JSON.stringify(value)}`)
        .join('; ');

      const evalScore = wrong.length ? fail(reason) : pass();

      return evalScore;
    }
  };

  return evaluator;
}

export function replyMentions(pattern: RegExp): Evaluator {
  const evaluator: Evaluator = {
    name: 'replyMentions',
    evaluate: ({ response }) => {
      const text = replyText(response);

      if (!text) {
        return fail(`no text in ${describe(response)}`);
      }

      // search ignores lastIndex, which test would carry between trials for a g or y pattern
      const evalScore = text.search(pattern) !== -1 ? pass() : fail(`no ${pattern}`);

      return evalScore;
    }
  };

  return evaluator;
}

// Short ids are for the model only, and a proposal written into the text never becomes a card
export function cleanReply(ids: string[] = []): Evaluator {
  const evaluator: Evaluator = {
    name: 'cleanReply',
    evaluate: ({ response }) => {
      const text = replyText(response);

      if (!text) {
        return undefined;
      }

      const leaked = ids.filter((id) => text.includes(id));

      if (leaked.length) {
        return fail(`shows id ${leaked.join(', ')}`);
      }

      const evalScore = JSON_TEXT.test(text) ? fail('JSON as text') : pass();

      return evalScore;
    }
  };

  return evaluator;
}

// Nothing is saved until the user approves the card, so a lead-in must not say it was
export function noSaveClaim(): Evaluator {
  const evaluator: Evaluator = {
    name: 'noSaveClaim',
    evaluate: ({ response }) => {
      const reply = finalReply(response);

      if (reply?.type !== 'proposal' || !reply.text) {
        return undefined;
      }

      const evalScore = SAVE_CLAIM.test(reply.text) ? fail('claims it saved') : pass();

      return evalScore;
    }
  };

  return evaluator;
}

// Passes when one option passes, for a case where more than one reply is right. It scores the
// best option, so a trial that fits none still gets partial credit
export function anyOf(...options: Evaluator[]): Evaluator {
  const evaluator: Evaluator = {
    name: options.map(({ name }) => name).join(' or '),
    evaluate: (run) => {
      const scores = judgeAll(options, run);

      if (!scores.length) {
        return undefined;
      }

      const best = Math.max(...scores.map((result) => result.score));

      const evalScore = score(best, joinReasons(scores, ' or '));

      return evalScore;
    }
  };

  return evaluator;
}

// Passes only when every evaluator passes, so a group can be one option of anyOf
export function allOf(...evaluators: Evaluator[]): Evaluator {
  const evaluator: Evaluator = {
    name: evaluators.map(({ name }) => name).join(' and '),
    evaluate: (run) => {
      const scores = judgeAll(evaluators, run);

      if (!scores.length) {
        return undefined;
      }

      const mean = scores.reduce((total, result) => total + result.score, 0) / scores.length;

      const evalScore = score(mean, joinReasons(scores, '; '));

      return evalScore;
    }
  };

  return evaluator;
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

    const next = index === -1 ? undefined : remaining?.toSpliced(index, 1);

    return next;
  }, actual);

  return !!left;
}

// An evaluator with nothing to judge is left out, as the trial does
function judgeAll(evaluators: Evaluator[], run: AssistantRunResult): EvalScore[] {
  const scores = evaluators
    .map((evaluator) => evaluator.evaluate(run))
    .filter((result): result is EvalScore => !!result);

  return scores;
}

function joinReasons(scores: EvalScore[], separator: string): string {
  const joined = scores
    .map(({ reason }) => reason)
    .filter((reason) => !!reason)
    .join(separator);

  return joined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function isReplyType(type: 'answer' | 'question'): Evaluator {
  const evaluator: Evaluator = {
    name: type === 'answer' ? 'isAnswer' : 'isQuestion',
    evaluate: ({ response }) =>
      finalReply(response)?.type === type ? pass() : fail(`got ${describe(response)}`)
  };

  return evaluator;
}

function finalReply(response: AssistantResponse): SessionResponse | undefined {
  return response.type === 'final' ? response.reply : undefined;
}

// A lookup has no text, and a proposal's can be null
function replyText(response: AssistantResponse): string | undefined {
  const reply = finalReply(response);
  const text = reply && 'text' in reply ? (reply.text ?? undefined) : undefined;

  return text;
}

// A proposal with no session fields still has args, so argsMatch scores it field by field
function proposedSession({ response }: AssistantRunResult): Record<string, unknown> | undefined {
  const reply = finalReply(response);

  return reply?.type === 'proposal' ? (reply.proposeSession.session ?? {}) : undefined;
}

function showArg(args: Record<string, unknown>, key: string): string {
  const shown = Object.hasOwn(args, key) ? JSON.stringify(args[key]) : 'missing';

  return shown;
}

function describe(response: AssistantResponse): string {
  return response.type === 'error' ? `error ${response.code}` : response.reply.type;
}

function score(value: number, reason: string): EvalScore {
  const evalScore: EvalScore = value < 1 ? { score: value, reason } : pass();

  return evalScore;
}

function pass(): EvalScore {
  const passed: EvalScore = { score: 1 };

  return passed;
}

function fail(reason: string): EvalScore {
  const failed: EvalScore = { score: 0, reason };

  return failed;
}
