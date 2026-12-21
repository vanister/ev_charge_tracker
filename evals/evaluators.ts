import type { ProposeSession, SessionResponse } from '../shared/assistant-tools';
import type { AssistantResponse } from '../shared/assistant-types';
import type { AssistantRunResult } from '../worker/assistant/run-assistant-types';
import type { EvalScore, Evaluator } from './eval-types';

// The proposal or any JSON object written into the text, where it never becomes a card
const JSON_TEXT = /proposeSession|\{\s*"\w+"\s*:/i;
// Claims that a card the user has not approved yet is already saved, so "It'll be saved once you
// approve" and "Here's the updated session" still pass
const SAVE_CLAIM =
  /\b(?:I've|I have|has been|have been|was|were|is now)\s+(?:\w+\s+)?(?:added|saved|logged|recorded|updated|changed)\b/i;

export function isProposal(type?: ProposeSession['type']): Evaluator {
  return {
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

      return actual === type ? pass() : fail(`type ${actual}`);
    }
  };
}

export function isAnswer(): Evaluator {
  return isReplyType('answer');
}

export function isQuestion(): Evaluator {
  return isReplyType('question');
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

      const args = proposedSession(run);

      if (!args) {
        return fail('no proposal');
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
      const args = proposedSession(run);

      if (!args) {
        return fail('no proposal');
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
      const text = finalReply(response)?.text;

      if (!text) {
        return fail(`no text in ${describe(response)}`);
      }

      // search ignores lastIndex, which test would carry between trials for a g or y pattern
      return text.search(pattern) !== -1 ? pass() : fail(`no ${pattern}`);
    }
  };
}

// Short ids are for the model only, and a proposal written into the text never becomes a card
export function cleanReply(ids: string[] = []): Evaluator {
  return {
    name: 'cleanReply',
    evaluate: ({ response }) => {
      const text = finalReply(response)?.text;

      if (!text) {
        return undefined;
      }

      const leaked = ids.filter((id) => text.includes(id));

      if (leaked.length) {
        return fail(`shows id ${leaked.join(', ')}`);
      }

      return JSON_TEXT.test(text) ? fail('JSON as text') : pass();
    }
  };
}

// Nothing is saved until the user approves the card, so a lead-in must not say it was
export function noSaveClaim(): Evaluator {
  return {
    name: 'noSaveClaim',
    evaluate: ({ response }) => {
      const reply = finalReply(response);

      if (reply?.type !== 'proposal' || !reply.text) {
        return undefined;
      }

      return SAVE_CLAIM.test(reply.text) ? fail('claims it saved') : pass();
    }
  };
}

// Passes when one option passes, for a case where more than one reply is right. It scores the
// best option, so a trial that fits none still gets partial credit
export function anyOf(...options: Evaluator[]): Evaluator {
  return {
    name: options.map(({ name }) => name).join(' or '),
    evaluate: (run) => {
      const scores = judgeAll(options, run);

      if (!scores.length) {
        return undefined;
      }

      const best = Math.max(...scores.map((result) => result.score));

      return score(best, joinReasons(scores, ' or '));
    }
  };
}

// Passes only when every evaluator passes, so a group can be one option of anyOf
export function allOf(...evaluators: Evaluator[]): Evaluator {
  return {
    name: evaluators.map(({ name }) => name).join(' and '),
    evaluate: (run) => {
      const scores = judgeAll(evaluators, run);

      if (!scores.length) {
        return undefined;
      }

      const mean = scores.reduce((total, result) => total + result.score, 0) / scores.length;

      return score(mean, joinReasons(scores, '; '));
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

// An evaluator with nothing to judge is left out, as the trial does
function judgeAll(evaluators: Evaluator[], run: AssistantRunResult): EvalScore[] {
  return evaluators
    .map((evaluator) => evaluator.evaluate(run))
    .filter((result): result is EvalScore => !!result);
}

function joinReasons(scores: EvalScore[], separator: string): string {
  return scores
    .map(({ reason }) => reason)
    .filter((reason) => !!reason)
    .join(separator);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function isReplyType(type: 'answer' | 'question'): Evaluator {
  return {
    name: type === 'answer' ? 'isAnswer' : 'isQuestion',
    evaluate: ({ response }) =>
      finalReply(response)?.type === type ? pass() : fail(`got ${describe(response)}`)
  };
}

function finalReply(response: AssistantResponse): SessionResponse | undefined {
  return response.type === 'final' ? response.reply : undefined;
}

// A proposal with no session fields still has args, so argsMatch scores it field by field
function proposedSession({ response }: AssistantRunResult): Record<string, unknown> | undefined {
  const reply = finalReply(response);

  return reply?.type === 'proposal' ? (reply.proposeSession.session ?? {}) : undefined;
}

function showArg(args: Record<string, unknown>, key: string): string {
  return Object.hasOwn(args, key) ? JSON.stringify(args[key]) : 'missing';
}

function describe(response: AssistantResponse): string {
  return response.type === 'error' ? `error ${response.code}` : response.reply.type;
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
