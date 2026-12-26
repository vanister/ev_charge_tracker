# Evals (assistant)

[← Architecture index](../ARCHITECTURE.md)

`evals/` is a manual harness that runs the assistant's real turn (`runAssistant`) against the real model on Workers AI, scores what comes back, and reports tokens and neurons. It is not part of `npm test` or CI: every run spends the Workers AI daily allowance that production shares (10,000 neurons on the free plan), so it runs by hand only.

```mermaid
flowchart LR
  npm["npm run eval<br/>(tsx evals/index.ts)"] --> index["index.ts<br/>reads evals/.env and env,<br/>picks suites"]
  index --> runSuite["evalRunner.ts runSuite<br/>connects, prints, saves JSON"]
  runSuite --> deps["evalDeps.ts<br/>remote env.AI, or restAi.ts"]
  runSuite --> core["runEvals.ts<br/>budget guard, k trials per case"]
  core --> run["runAssistant<br/>(the Worker's own turn)"]
  core --> evaluators["evaluators.ts<br/>scores each trial"]
  runSuite --> report["formatReport.ts → console<br/>evals/results/*.json"]
  replay["npm run eval:report [file]<br/>(tsx evals/report.ts)"] --> saved["reads a saved report,<br/>the newest by default"]
  saved --> report
```

## Running

`npm run eval` needs `wrangler login` once, or [REST access](#without-wrangler-login); no token or account id lives in the repo. Options come from the shell or `evals/.env` (gitignored; copy `evals/.env.example`), and a variable set in the shell wins over the file:

| Option         | Default | Meaning                                                                  |
| -------------- | ------- | ------------------------------------------------------------------------ |
| `EVAL_SUITES`  | all     | Suite names, comma separated                                             |
| `EVAL_CASES`   | all     | Case ids or parts of them, comma separated; `revise` runs revise-pending |
| `EVAL_K`       | 3       | Trials per case                                                          |
| `EVAL_FORCE`   | off     | `1` runs a suite whose estimate is over the cap                          |
| `EVAL_VERBOSE` | off     | `1` shows each failing case's conversation and what the model sent back  |
| `EVAL_REST`    | off     | `1` calls Workers AI over its REST API, without Wrangler's login         |

The assistant config comes from the Worker's vars through `getPlatformProxy`, so a var set in `.dev.vars` applies to the evals too.

Before calling the model, each suite prints its cases and a worst-case neuron estimate: each case's built prompt at 4 characters per token, plus `maxOutputTokens` of output, at Gemma 4 26B rates. A suite over **1,000 neurons** is refused unless forced. Real runs cost about half the estimate (about 10 neurons per call), since Workers AI reports the actual neurons. The process exits 1 when a run can't finish (over budget, no cases matched, quota ran out, Wrangler failed); low scores never fail it.

**Reports.** The console report is colored on a terminal (not when piped or with `NO_COLOR` set). With `EVAL_VERBOSE=1`, each failing case also lists its conversation and the model's responses, with identical responses across trials shown once with a count. `npm run eval:report [file]` prints a saved report again, the newest in `evals/results/` by default, without calling Wrangler or the model.

### Without Wrangler login

`EVAL_REST=1` sends each call to the Workers AI REST API (`restAi.ts`), for machines that can't log in, such as a cloud session. The prompt, parsing and scoring are the same; only the transport differs. Vars still come from Wrangler, with remote bindings off. A failed call prints why, such as a rejected token.

| Variable                | Meaning                                                                         |
| ----------------------- | ------------------------------------------------------------------------------- |
| `CLOUDFLARE_ACCOUNT_ID` | The account that runs the model                                                 |
| `CLOUDFLARE_API_TOKEN`  | A [Workers AI token](https://developers.cloudflare.com/workers-ai/get-started/rest-api/); leave unset if a proxy adds it |
| `NODE_USE_ENV_PROXY`    | `1` behind an HTTPS proxy, so Node's `fetch` goes through it                    |

Node reads `NODE_USE_ENV_PROXY` at startup, so set it in the shell, not in `evals/.env`. A Claude cloud environment holds the token as a network secret for `api.cloudflare.com` (header `Authorization`, prefix `Bearer`), so it never enters the session, and sets the other variables in the environment.

**Debugging.** `.zed/debug.json` has three Zed scenarios, each running `node --import tsx` in one process: "Eval: smoke" (create-clear at k = 1, about 11 neurons), "Eval: run" (options from `evals/.env`) and "Eval: current file" (a scratch script, such as one with a fake LLM, which spends nothing).

## Scoring

- Each evaluator scores a trial from 0 to 1, with a reason when it's below 1. A trial's score is the mean of its evaluators.
- An evaluator returns no score when it has nothing to judge, such as `cleanReply` on a proposal with `null` text. The trial leaves it out of its mean and its pass check, so a wrong proposal isn't padded with free points.
- A trial **passes** only when every evaluator scores 1, since one wrong field is still a wrong card to the user.
- A case runs k trials in parallel. Its score is the mean of its trials, for trends and partial credit, and it **passes** when at least 80% of its trials pass. At the default k = 3 that means all 3; at k = 5, 4 of 5.
- `unavailable` is retried once. `quota_exhausted` stops the run, leaves the cut-short case out and sets `stopped`. A throw becomes a failed trial.
- Every trial's `passed` is in the report, so pass@k and pass^k can be worked out later.

Evaluators (`evaluators.ts`) are small factories that work for any area:

- `isProposal(type?)`: the final reply is a proposal, and its `proposeSession.type` is `type` when one is given.
- `isAnswer()`, `isQuestion()` and `replyMentions(pattern)`, which reads the final reply's `text`.
- `argsMatch(expected)`: reads the proposal's `proposeSession.session` (empty when left out). The fraction of expected fields that match. Nested objects need the same keys, and arrays match as multisets at any depth (same length, each expected item uses up a different actual item, any order), since the model may list items in any order. An empty `expected` scores 0 with `no expected args`, since that is a bug in the case.
- `argsOmit(keys)`: the fraction of session fields correctly left out.
- `callsTool(name, expected = {})`: the model made exactly one call, to `name`, and its args match `expected`. An expected `undefined` means the arg must be left out, and a `null` counts as left out. It reads the raw call, so it works for a tool that isn't a reply, such as `findSessions`. `findsSessions` (`evals/sessions/sessionEvaluators.ts`) builds on it for lookups that more than one pair of days can answer.
- `cleanReply(ids = [])`: every case gets it. It checks the final reply's `text`. It fails text that shows one of the given short ids or holds JSON: `proposeSession`, ignoring case, or any JSON object shape. It has nothing to judge on a proposal with `null` text. The sessions suite passes its context's ids.
- `noSaveClaim()`: every sessions case gets it. It fails a proposal's text that claims the session was added, saved, logged, recorded, updated or changed, since nothing is saved until the user approves the card.
- `anyOf(...options)` and `allOf(...evaluators)`: for a case where more than one reply is right. `anyOf` scores its best option and passes when one passes; `allOf` scores the mean and passes only when every evaluator passes, so a group can be one option. Both join the reasons of what they scored.

## Adding a case or a suite

- **Case:** add an entry to the suite's cases file, such as `evals/sessions/sessionCases.ts`. Build the request with the suite's fixtures, never by hand, so it matches what the app sends.
- **Suite:** add `evals/<area>/` with fixtures and a cases file, and one entry in `evals/suites.ts`.
- **Sessions fixtures** (`evals/sessions/sessionFixtures.ts`) start from the app's defaults (1 vehicle, the 4 `DEFAULT_LOCATIONS` found by name, 5 sessions) with fixed ids and a fixed `NOW` (Sat 2026-11-28 09:30). `buildRequest` is a returning user, with the vehicle and Home as last used, so the context has both defaults; `buildFirstUseRequest` has nothing last used, so only the single vehicle has a default. Requests, and card history from `withCard`, are built with the app's own helpers. `withCard` parses its reply with `sessionResponseSchema` like the Worker does, so history replays a proposal's fields in the schema's order as the app does. `evals/evalTimeZone.ts` pins the process to `America/Los_Angeles` on import, so the context and the expected dates always agree. The listed sessions have 4 older ones behind them that only a lookup finds: `buildFoundRequest` is the follow-up to an approved lookup, run with the app's `findSessions`, and `withLookup` is an answered lookup in the history.

## Suites

| Suite      | Cases | What it covers                                                                                                                                                          |
| ---------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sessions` | 25    | Adds (clear, sparse and complete), cents to dollars, odometer and gas fields, an update to a listed session, revising a pending card, changing a card twice, changing a session the user just approved, a new add after approved or discarded cards, answering the energy question, a first use with no location default, a question when energy is missing, calling `findSessions` for sessions that aren't listed, answering from a listed session without it, answering from a found result (one session, the oldest, two totals and none), a new add after an answered lookup |

## The core stays wrappable

The core (`runEvals.ts`, `evaluators.ts`, `formatReport.ts`, `eval-types.ts`) takes options and an LLM and returns `Result<EvalReport>`, so an MCP stdio server can wrap it later:

- it never prints, since a stdio server owns stdout; the estimate goes through `onEstimate` and progress through `onProgress`
- it never reads env; only the entry points (`index.ts`, `report.ts`) do, through `evalCli.ts`
- it validates its own options (k a whole number of at least 1, a cap that isn't `NaN`), since an MCP caller passes user input
- `formatReport` is plain text unless asked for color or verbose output, so an MCP tool gets no escape codes
- importing `suites.ts` only builds the cases and pins `TZ`, so a wrapper can import the suite list; `runSuite` always returns a `Result`, even when Wrangler fails
- `getPlatformProxy` logs to stdout, so a wrapper needs to quiet Wrangler's logging

## Results and baselines

Each run writes the full `EvalReport` to `evals/results/<UTC time>-<suite>-p<prompt version>-<model>.json` (gitignored). Each case holds its `conversation`: `{ role: 'user', message }` for user turns, including card notes, and `{ role: 'assistant', reply }` for the model's replies, ending with the case's message. Each trial holds the model's `response`. The system prompt and the context are left out; the cases files have the full requests. Fixture data only, never user data. A baseline is one of those files, run at k = 5, copied to `evals/baselines/`, which is gitignored too, so results and baselines stay local and out of the public repo. Compare runs only at the same k and on the same fixtures.
