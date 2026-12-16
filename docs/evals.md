# Evals (assistant)

[← Architecture index](../ARCHITECTURE.md)

`evals/` is a manual harness that runs the assistant's real turn (`runAssistant`) against the real model on Workers AI, scores what comes back, and reports tokens and neurons. It is not part of `npm test` or CI: every run spends the Workers AI daily allowance that production shares (10,000 neurons on the free plan), so it runs by hand only.

```mermaid
flowchart LR
  npm["npm run eval<br/>(tsx evals/index.ts)"] --> index["index.ts<br/>reads evals/.env and env,<br/>picks suites"]
  index --> runSuite["evalRunner.ts runSuite<br/>connects, prints, saves JSON"]
  runSuite --> deps["evalDeps.ts<br/>getPlatformProxy → remote env.AI"]
  runSuite --> core["runEvals.ts<br/>budget guard, k trials per case"]
  core --> run["runAssistant<br/>(the Worker's own turn)"]
  core --> evaluators["evaluators.ts<br/>scores each trial"]
  runSuite --> report["formatReport.ts → console<br/>evals/results/*.json"]
  replay["npm run eval:report [file]<br/>(tsx evals/report.ts)"] --> saved["reads a saved report,<br/>the newest by default"]
  saved --> report
```

## Running

`npm run eval` needs `wrangler login` once; no token or account id lives in the repo. Options come from the shell or `evals/.env` (gitignored; copy `evals/.env.example`), and a variable set in the shell wins over the file:

| Option | Default | Meaning |
|---|---|---|
| `EVAL_SUITES` | all | Suite names, comma separated |
| `EVAL_CASES` | all | Case ids or parts of them, comma separated; `revise` runs revise-pending |
| `EVAL_K` | 3 | Trials per case |
| `EVAL_FORCE` | off | `1` runs a suite whose estimate is over the cap |
| `EVAL_VERBOSE` | off | `1` shows each failing case's conversation and what the model sent back |

Before calling the model, each suite prints its cases and a worst-case neuron estimate: each case's built prompt at 4 characters per token, plus `maxOutputTokens` of output, at Gemma 4 26B rates. A suite over **1,000 neurons** is refused unless forced. Real runs cost about half the estimate (about 10 neurons per call), since Workers AI reports the actual neurons. The process exits 1 when a run can't finish (over budget, no cases matched, quota ran out, Wrangler failed); low scores never fail it.

**Reports.** The console report is colored on a terminal (not when piped or with `NO_COLOR` set). With `EVAL_VERBOSE=1`, each failing case also lists its conversation and the model's responses, with identical responses across trials shown once with a count. `npm run eval:report [file]` prints a saved report again, the newest in `evals/results/` by default, without calling Wrangler or the model.

**Debugging.** `.zed/debug.json` has three Zed scenarios, each running `node --import tsx` in one process: "Eval: smoke" (create-clear at k = 1, about 11 neurons), "Eval: run" (options from `evals/.env`) and "Eval: current file" (a scratch script, such as one with a fake LLM, which spends nothing).

## Scoring

- Each evaluator scores a trial from 0 to 1, with a reason when it's below 1. A trial's score is the mean of its evaluators.
- An evaluator returns no score when it has nothing to judge, such as `cleanReply` and `noFigures` on a tool call. The trial leaves it out of its mean and its pass check, so a wrong tool call isn't padded with free points.
- A trial **passes** only when every evaluator scores 1, since one wrong field is still a wrong card to the user.
- A case runs k trials in parallel. Its score is the mean of its trials, for trends and partial credit, and it **passes** when at least 80% of its trials pass. At the default k = 3 that means all 3; at k = 5, 4 of 5.
- `unavailable` is retried once. `quota_exhausted` stops the run, leaves the cut-short case out and sets `stopped`. A throw becomes a failed trial.
- Every trial's `passed` is in the report, so pass@k and pass^k can be worked out later.

Evaluators (`evaluators.ts`) are small factories that work for any area:

- `isToolCall(tool, action?)`: checks `action` only when one is given, and fails with `no action` when the call has none, since only `proposeSession` takes one.
- `isReply()` and `replyMentions(pattern)`.
- `argsMatch(expected)`: the fraction of expected fields that match. Nested objects need the same keys, and arrays match as multisets at any depth (same length, each expected item uses up a different actual item, any order), since the model may list `askStats` metrics in any order. An empty `expected` scores 0 with `no expected args`, since that is a bug in the case.
- `argsOmit(keys)`: the fraction of fields correctly left out.
- `cleanReply(ids = [])`: every case gets it. It fails a reply that shows one of the given short ids or writes a tool call as text: any tool name from `toolCallSchema`, ignoring case, or any JSON object shape. It has nothing to judge on a tool call. The sessions suite passes its context's ids; the dashboard sends no ids, so it passes none.
- `noFigures()`: every dashboard case gets it. It fails a text reply that states a figure with a unit (money, kWh, miles, sessions, dollars, cents or a percentage), since the app computes every number. A bare number passes, so filter labels such as "Last 31 Days" can be read back.

## Adding a case or a suite

- **Case:** add an entry to the suite's cases file, such as `evals/sessions/sessionCases.ts`. Build the request with the suite's fixtures, never by hand, so it matches what the app sends.
- **Suite:** add `evals/<area>/` with fixtures and a cases file, and one entry in `evals/suites.ts`.
- **Sessions fixtures** (`evals/sessions/sessionFixtures.ts`) start from the app's defaults (1 vehicle, the 4 `DEFAULT_LOCATIONS` found by name, 5 sessions) with fixed ids and a fixed `NOW` (Sat 2026-11-28 09:30), and build requests and card history with the app's own helpers. `evals/evalTimeZone.ts` pins the process to `America/Los_Angeles` on import, so the context and the expected dates always agree.
- **Dashboard fixtures** (`evals/dashboard/dashboardFixtures.ts`) are written out by hand and typed by `DashboardContext`: the same `NOW`, 2 vehicles, the 4 default location names and a `Last 31 Days` filter with all vehicles and locations. `buildRequest(message, { filter, history })` overrides parts of the filter. `withAnswer(userText, args, title)` builds the history the app must send after an answer card: the user turn, the `askStats` call, a tool result of "The app showed the answer to the user." and the card's title as text, never the numbers. Real user data only becomes a fixture as a redacted copy.

## Suites

| Suite | Cases | What it covers |
|---|---|---|
| `sessions` | 5 | Creates, cents to dollars, odometer and gas fields, an update to a listed session, revising a pending card |
| `dashboard` | 18 | Metric picks, `groupBy` and `sort`, a named location answered by `groupBy`, a follow-up after an answer, "just tell me" still calling the tool, and text replies for out-of-filter, why, prediction, metric meaning, current filter and off-topic questions |

The dashboard suite scores only the model's tool call and replies; the app's answer math gets unit tests, so a math bug never looks like a model failure (evals that also ran the resolver and checked the card were rejected for that reason). The dashboard area has no client yet, so this suite is what proves its prompt and tool contract, and it should pass at k = 3, along with the sessions suite as a regression check, before the Dashboard UI is built on it. At k = 3 its worst-case estimate is about 1,100 neurons, over the 1,000 cap, so a full run is refused unless forced; real runs cost about half that.

## The core stays wrappable

The core (`runEvals.ts`, `evaluators.ts`, `formatReport.ts`, `eval-types.ts`) takes options and an LLM and returns `Result<EvalReport>`, so an MCP stdio server can wrap it later:

- it never prints, since a stdio server owns stdout; progress goes through `onProgress`
- it never reads env; only the entry points (`index.ts`, `report.ts`) do, through `evalCli.ts`
- it validates its own options (k a whole number of at least 1, a cap that isn't `NaN`), since an MCP caller passes user input
- `formatReport` is plain text unless asked for color or verbose output, so an MCP tool gets no escape codes
- importing `suites.ts` only builds the cases and pins `TZ`, so a wrapper can import the suite list; `runSuite` always returns a `Result`, even when Wrangler fails
- `getPlatformProxy` logs to stdout, so a wrapper needs to quiet Wrangler's logging

## Results and baselines

Each run writes the full `EvalReport` to `evals/results/<UTC time>-<suite>-p<prompt version>-<model>.json` (gitignored). Each case holds its `conversation`: `{ role, message }` for user and assistant turns, `{ role: 'tool', name, args }` for a tool call, ending with the case's message. Each trial holds the model's `response`. Tool results, the system prompt and the context are left out; the cases files have the full requests. Fixture data only, never user data. A baseline is one of those files, run at k = 5, copied to `evals/baselines/`, which is gitignored too, so results and baselines stay local and out of the public repo. Compare runs only at the same k and on the same fixtures.
